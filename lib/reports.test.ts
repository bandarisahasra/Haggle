import { describe, expect, it } from "vitest";
import { optimizeWorkload } from "./engine";
import { InMemoryIpRateLimiter } from "./limits";
import {
  MAX_REPORT_BODY_BYTES,
  assertValidSupabaseServiceKey,
  generateReportSlug,
  getSupabaseAdmin,
  handleReportsPost,
  isSupabaseConfigured,
  normalizeSupabaseUrl,
  toPublicReport,
  type CreateReportError,
  type CreateReportSuccess,
  type ReportRow,
  type ReportsSupabaseClientLike,
} from "./reports";
import { createDefaultWorkloadLine, toEngineWorkloadLine } from "./schema";
import { buildReportShareUrl, getSiteUrl } from "./site-url";

describe("reports saving, slug generation, and public stripping (lib/reports.ts)", () => {
  it("generates unguessable URL-safe slugs of at least 10 characters", () => {
    const slugs = new Set<string>();
    for (let i = 0; i < 50; i++) {
      const slug = generateReportSlug();
      expect(slug.length).toBeGreaterThanOrEqual(10);
      expect(slug).toMatch(/^[A-Za-z0-9_-]+$/);
      slugs.add(slug);
    }
    expect(slugs.size).toBe(50);
  });

  it("strips email, company, role, spend_band, and internal id from public reports", () => {
    const lines = [createDefaultWorkloadLine("line-1")];
    const result = optimizeWorkload(lines.map(toEngineWorkloadLine));
    const dirtyRow: ReportRow = {
      id: "550e8400-e29b-41d4-a716-446655440000",
      slug: "abc123XYZ999",
      workload: lines,
      result,
      annual_savings: result.annualSavings,
      monthly_savings: result.listPriceMonthlySavings,
      created_at: "2026-12-26T00:00:00Z",
      email: "founder@secretcorp.com",
      company: "SecretCorp Inc",
      role: "CTO",
      spend_band: "$10k-$50k",
    };

    const pub = toPublicReport(dirtyRow);
    const serialized = JSON.stringify(pub);

    expect(pub.slug).toBe("abc123XYZ999");
    expect(pub.annualSavings).toBeCloseTo(result.annualSavings, 10);
    expect(pub.monthlySavings).toBeCloseTo(result.listPriceMonthlySavings, 10);
    expect("email" in pub).toBe(false);
    expect("company" in pub).toBe(false);
    expect("role" in pub).toBe(false);
    expect("spend_band" in pub).toBe(false);
    expect("id" in pub).toBe(false);
    expect(serialized).not.toContain("secretcorp");
    expect(serialized).not.toContain("founder@");
  });

  it("degrades gracefully when Supabase env vars are missing", async () => {
    expect(isSupabaseConfigured({ NODE_ENV: "test" })).toBe(false);
    expect(
      isSupabaseConfigured({
        NODE_ENV: "test",
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: "service-role",
      })
    ).toBe(true);

    const req = new Request("http://localhost/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lines: [createDefaultWorkloadLine("line-1")] }),
    });
    const res = await handleReportsPost(req, { env: { NODE_ENV: "test" } });
    expect(res.status).toBe(503);
    const json = (await res.json()) as CreateReportError;
    expect(json.ok).toBe(false);
    expect(json.errorCode).toBe("STORAGE_UNAVAILABLE");
  });

  it("validates payload, enforces size and rate limits, and recomputes savings on the server", async () => {
    let insertedRow: Record<string, unknown> | null = null;
    const limiter = new InMemoryIpRateLimiter({ windowLimit: 3, dailyLimit: 5 });

    // Invalid workload rejected (400)
    const badReq = new Request("http://localhost/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "1.2.3.4" },
      body: JSON.stringify({ lines: [] }),
    });
    const badRes = await handleReportsPost(badReq, {
      limiter,
      insertReport: async (row) => ({ data: { slug: row.slug }, error: null }),
    });
    expect(badRes.status).toBe(400);

    // Oversized payload rejected (413)
    const hugeReq = new Request("http://localhost/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "1.2.3.4" },
      body: "x".repeat(MAX_REPORT_BODY_BYTES + 10),
    });
    const hugeRes = await handleReportsPost(hugeReq, {
      limiter,
      insertReport: async (row) => ({ data: { slug: row.slug }, error: null }),
    });
    expect(hugeRes.status).toBe(413);

    // Valid request succeeds and recomputes on server (even if client sneaks fake totals)
    const line = createDefaultWorkloadLine("line-1");
    const expected = optimizeWorkload([toEngineWorkloadLine(line)]);
    const validReq = new Request("http://localhost/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "1.2.3.4" },
      body: JSON.stringify({
        lines: [line],
        annualSavings: 999_999_999, // ignored by server
      }),
    });
    const okRes = await handleReportsPost(validReq, {
      limiter,
      slugGenerator: () => "fixedSlug1234",
      insertReport: async (row) => {
        insertedRow = row;
        return { data: { id: "uuid-1", slug: row.slug }, error: null };
      },
    });
    expect(okRes.status).toBe(201);
    const okJson = (await okRes.json()) as CreateReportSuccess;
    expect(okJson).toEqual({
      ok: true,
      slug: "fixedSlug1234",
      url: "http://localhost/r/fixedSlug1234",
    });
    expect(insertedRow).not.toBeNull();
    expect((insertedRow as unknown as ReportRow).annual_savings).toBeCloseTo(
      expected.annualSavings,
      10
    );

    // Rate limit enforced on 3rd valid call (windowLimit: 2)
    const thirdReq = new Request("http://localhost/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "1.2.3.4" },
      body: JSON.stringify({ lines: [line] }),
    });
    const rateRes = await handleReportsPost(thirdReq, {
      limiter,
      insertReport: async (row) => ({ data: { slug: row.slug }, error: null }),
    });
    expect(rateRes.status).toBe(429);
  });

  it("returns HTTP 500 and no link when mocked Supabase insert fails or returns no row, and rejects sb_publishable_ keys", async () => {
    expect(() => assertValidSupabaseServiceKey("sb_publishable_abc123")).toThrow(
      /publishable key/
    );
    expect(
      normalizeSupabaseUrl("https://qvqtbkvlzovmgzscmdpo.supabase.co/rest/v")
    ).toBe("https://qvqtbkvlzovmgzscmdpo.supabase.co");
    expect(() => normalizeSupabaseUrl("not-a-url")).toThrow(/valid URL/);
    expect(() =>
      getSupabaseAdmin({
        NODE_ENV: "test",
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: "sb_publishable_abc123",
      })
    ).toThrow(/sb_publishable_/);

    const line = createDefaultWorkloadLine("line-1");
    const failingClient: ReportsSupabaseClientLike = {
      from: () => ({
        insert: () => ({
          select: () => ({
            single: async () => ({
              data: null,
              error: { code: "42501", message: "new row violates row-level security policy" },
            }),
          }),
        }),
      }),
    };

    const failReq = new Request("http://localhost/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "9.9.9.9" },
      body: JSON.stringify({ lines: [line] }),
    });
    const failRes = await handleReportsPost(failReq, {
      limiter: new InMemoryIpRateLimiter(),
      supabaseClient: failingClient,
    });
    expect(failRes.status).toBe(500);
    const failJson = (await failRes.json()) as CreateReportError & { url?: string };
    expect(failJson.ok).toBe(false);
    expect(failJson.errorCode).toBe("STORAGE_ERROR");
    expect(failJson.message).toBe("We couldn't save this report. Please try again.");
    expect(failJson.url).toBeUndefined();

    const emptyDataClient: ReportsSupabaseClientLike = {
      from: () => ({
        insert: () => ({
          select: () => ({
            single: async () => ({
              data: null,
              error: null,
            }),
          }),
        }),
      }),
    };
    const emptyReq = new Request("http://localhost/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "9.9.9.8" },
      body: JSON.stringify({ lines: [line] }),
    });
    const emptyRes = await handleReportsPost(emptyReq, {
      limiter: new InMemoryIpRateLimiter(),
      supabaseClient: emptyDataClient,
    });
    expect(emptyRes.status).toBe(500);
    const emptyJson = (await emptyRes.json()) as CreateReportError & { url?: string };
    expect(emptyJson.ok).toBe(false);
    expect(emptyJson.url).toBeUndefined();
  });

  it("builds absolute share URLs preferring NEXT_PUBLIC_SITE_URL, then request origin, then VERCEL_URL", () => {
    expect(
      buildReportShareUrl(
        "abc1234567",
        {
          NODE_ENV: "test",
          NEXT_PUBLIC_SITE_URL: "https://haggle.example.com/",
          VERCEL_URL: "preview-123.vercel.app",
        },
        "http://localhost:3000/api/reports"
      )
    ).toBe("https://haggle.example.com/r/abc1234567");

    expect(
      buildReportShareUrl(
        "abc1234567",
        {
          NODE_ENV: "test",
          VERCEL_URL: "preview-123.vercel.app",
        },
        "https://staging.haggle.dev/api/reports"
      )
    ).toBe("https://staging.haggle.dev/r/abc1234567");

    expect(
      buildReportShareUrl("abc1234567", {
        NODE_ENV: "test",
        VERCEL_URL: "my-app.vercel.app",
      })
    ).toBe("https://my-app.vercel.app/r/abc1234567");

    expect(getSiteUrl({ NODE_ENV: "test" })).toBe("http://localhost:3000");
  });
});
