import { describe, expect, it } from "vitest";
import {
  INTAKE_FALLBACK_MESSAGE,
  handleIntakePost,
  type IntakeErrorPayload,
  type IntakeSuccessPayload,
} from "./handler";
import {
  MAX_INTAKE_TEXT_LENGTH,
  computeAveragesFromMonthlyTotals,
  inferProvider,
  inferProviderFromModel,
  intakeLineToDraft,
  intakeOutputSchema,
  intakeRequestSchema,
  parseIntakeOutput,
} from "./schema";
import {
  InMemoryIntakeLimiter,
  estimateIntakeCostUsd,
} from "../limits";

function makeValidOutput() {
  return {
    lines: [
      {
        label: "Support bot",
        provider: "anthropic",
        modelId: "claude-opus-5-6",
        originalModelText: "Claude Opus",
        requestsPerMonth: 40_000,
        inputTokensPerRequest: 2_000,
        outputTokensPerRequest: 400,
        monthlyInputTokens: null,
        monthlyOutputTokens: null,
        taskType: "chat",
        secondaryTasks: null,
        qualityRequirement: "good_enough",
        repeatedPrefixPercent: 50,
        batchablePercent: 0,
        inferred: {
          provider: false,
          modelId: true,
          requestsPerMonth: false,
          inputTokensPerRequest: true,
          outputTokensPerRequest: true,
          taskType: false,
          qualityRequirement: true,
          repeatedPrefixPercent: true,
          batchablePercent: true,
        },
        notes: "Mapped Claude Opus to claude-opus-5-6.",
      },
    ],
  };
}

describe("intake Zod schema validation (lib/intake/schema.ts)", () => {
  it("1. accepts valid structured output", () => {
    const result = parseIntakeOutput(JSON.stringify(makeValidOutput()));
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.lines).toHaveLength(1);
    expect(result.data.lines[0].modelId).toBe("claude-opus-5-6");
    expect(result.data.lines[0].inferred.modelId).toBe(true);
  });

  it("2. rejects output with a missing required field", () => {
    const payload = makeValidOutput();
    const incomplete = {
      lines: [
        {
          ...payload.lines[0],
          inferred: {
            provider: false,
            modelId: true,
            requestsPerMonth: false,
            inputTokensPerRequest: true,
            outputTokensPerRequest: true,
            taskType: false,
            qualityRequirement: true,
            repeatedPrefixPercent: true,
            // batchablePercent intentionally omitted
          },
        },
      ],
    };
    const result = parseIntakeOutput(JSON.stringify(incomplete));
    expect(result.success).toBe(false);
  });

  it("3. rejects bad enum values (provider, modelId, taskType, qualityRequirement)", () => {
    const badTask = makeValidOutput();
    (badTask.lines[0] as Record<string, unknown>).taskType = "translation";
    expect(parseIntakeOutput(JSON.stringify(badTask)).success).toBe(false);

    const badModel = makeValidOutput();
    (badModel.lines[0] as Record<string, unknown>).modelId = "gpt-4o";
    expect(parseIntakeOutput(JSON.stringify(badModel)).success).toBe(false);

    const mismatchedProvider = makeValidOutput();
    (mismatchedProvider.lines[0] as Record<string, unknown>).provider = "openai";
    expect(intakeOutputSchema.safeParse(mismatchedProvider).success).toBe(false);
  });

  it("4. rejects percentage over 100 and negative numbers", () => {
    const over100 = makeValidOutput();
    over100.lines[0].repeatedPrefixPercent = 120;
    expect(parseIntakeOutput(JSON.stringify(over100)).success).toBe(false);

    const negative = makeValidOutput();
    negative.lines[0].requestsPerMonth = -5;
    expect(parseIntakeOutput(JSON.stringify(negative)).success).toBe(false);
  });

  it("5. rejects extra unexpected fields (.strict())", () => {
    const extraLineField = makeValidOutput();
    (extraLineField.lines[0] as Record<string, unknown>).monthlyCostUsd = 999;
    expect(parseIntakeOutput(JSON.stringify(extraLineField)).success).toBe(false);

    const extraRootField = {
      ...makeValidOutput(),
      recommendation: "Switch to Haiku",
    };
    expect(parseIntakeOutput(JSON.stringify(extraRootField)).success).toBe(false);
  });

  it("6. rejects invalid JSON", () => {
    const result = parseIntakeOutput("{not valid json");
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toContain("invalid JSON");
    }
  });

  it("enforces request input limits (non-empty and <= 1,500 chars)", () => {
    expect(intakeRequestSchema.safeParse({ text: "   " }).success).toBe(false);
    expect(
      intakeRequestSchema.safeParse({ text: "a".repeat(MAX_INTAKE_TEXT_LENGTH + 1) })
        .success
    ).toBe(false);
    expect(
      intakeRequestSchema.safeParse({ text: "40k chats/mo on GPT-6.2 Sol" }).success
    ).toBe(true);
  });

  it("leaves requestsPerMonth and per-request averages null when only monthly token totals are given", () => {
    const totalsOnly = {
      lines: [
        {
          label: "Monthly batch",
          provider: "openai",
          modelId: "gpt-6.2-sol",
          originalModelText: "GPT-6.2 Sol",
          requestsPerMonth: null,
          inputTokensPerRequest: null,
          outputTokensPerRequest: null,
          monthlyInputTokens: 1_000_000,
          monthlyOutputTokens: 500_000,
          taskType: "summarisation",
          secondaryTasks: null,
          qualityRequirement: null,
          repeatedPrefixPercent: null,
          batchablePercent: null,
          inferred: {
            provider: false,
            modelId: false,
            requestsPerMonth: false,
            inputTokensPerRequest: false,
            outputTokensPerRequest: false,
            taskType: false,
            qualityRequirement: false,
            repeatedPrefixPercent: false,
            batchablePercent: false,
          },
          notes: "Only monthly token totals provided; per-request averages left null.",
        },
      ],
    };

    const result = parseIntakeOutput(JSON.stringify(totalsOnly));
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.lines[0].requestsPerMonth).toBeNull();
    expect(result.data.lines[0].inputTokensPerRequest).toBeNull();
    expect(result.data.lines[0].outputTokensPerRequest).toBeNull();
    expect(result.data.lines[0].monthlyInputTokens).toBe(1_000_000);
    expect(result.data.lines[0].monthlyOutputTokens).toBe(500_000);
  });

  it("preserves originalModelText for unknown models and keeps missing fields null without inventing values", () => {
    const unknownModelPayload = {
      lines: [
        {
          label: null,
          provider: "openai",
          modelId: "gpt-6.2-sol",
          originalModelText: "GPT-4o",
          requestsPerMonth: null,
          inputTokensPerRequest: null,
          outputTokensPerRequest: null,
          monthlyInputTokens: null,
          monthlyOutputTokens: null,
          taskType: "chat",
          secondaryTasks: ["content generation", "summarisation"],
          qualityRequirement: null,
          repeatedPrefixPercent: null,
          batchablePercent: null,
          inferred: {
            provider: true,
            modelId: true,
            requestsPerMonth: false,
            inputTokensPerRequest: false,
            outputTokensPerRequest: false,
            taskType: true,
            qualityRequirement: false,
            repeatedPrefixPercent: false,
            batchablePercent: false,
          },
          notes: "Suggested gpt-6.2-sol for GPT-4o; also mentioned content generation and summarisation.",
        },
      ],
    };

    const result = parseIntakeOutput(JSON.stringify(unknownModelPayload));
    expect(result.success).toBe(true);
    if (!result.success) return;
    const line = result.data.lines[0];
    expect(line.originalModelText).toBe("GPT-4o");
    expect(line.inferred.modelId).toBe(true);
    expect(line.requestsPerMonth).toBeNull();
    expect(line.inputTokensPerRequest).toBeNull();
    expect(line.outputTokensPerRequest).toBeNull();
    expect(line.qualityRequirement).toBeNull();
    expect(line.repeatedPrefixPercent).toBeNull();
    expect(line.batchablePercent).toBeNull();
    expect(line.secondaryTasks).toEqual(["content generation", "summarisation"]);
  });

  it("derives provider from recognisable model names (e.g. GPT-4o -> openai) and requires taskType", () => {
    expect(inferProviderFromModel(null, "GPT-4o")).toBe("openai");
    expect(inferProviderFromModel(null, "Claude 3.5 Sonnet")).toBe("anthropic");
    expect(inferProviderFromModel(null, "Gemini Pro")).toBe("google");

    // If LLM leaves provider null for GPT-4o, parseIntakeOutput infers openai
    const missingProvider = {
      lines: [
        {
          label: "Chatbot",
          provider: null,
          modelId: "gpt-6.2-sol",
          originalModelText: "GPT-4o",
          requestsPerMonth: null,
          inputTokensPerRequest: null,
          outputTokensPerRequest: null,
          monthlyInputTokens: null,
          monthlyOutputTokens: null,
          taskType: "chat",
          secondaryTasks: null,
          qualityRequirement: null,
          repeatedPrefixPercent: null,
          batchablePercent: null,
          inferred: {
            provider: false,
            modelId: true,
            requestsPerMonth: false,
            inputTokensPerRequest: false,
            outputTokensPerRequest: false,
            taskType: true,
            qualityRequirement: false,
            repeatedPrefixPercent: false,
            batchablePercent: false,
          },
          notes: "Chatbot responses -> chat.",
        },
      ],
    };

    const parsed = parseIntakeOutput(JSON.stringify(missingProvider));
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.lines[0].provider).toBe("openai");
    expect(parsed.data.lines[0].inferred.provider).toBe(true);
    expect(parsed.data.lines[0].taskType).toBe("chat");

    // taskType must never be null
    const nullTask = makeValidOutput();
    (nullTask.lines[0] as Record<string, unknown>).taskType = null;
    expect(parseIntakeOutput(JSON.stringify(nullTask)).success).toBe(false);
  });

  it("computes exact per-request averages from monthly token totals and request count", () => {
    const averages = computeAveragesFromMonthlyTotals(
      { input: 1_000_000, output: 500_000 },
      10_000
    );
    expect(averages).toEqual({
      inputTokensPerRequest: 100,
      outputTokensPerRequest: 50,
    });

    expect(
      computeAveragesFromMonthlyTotals({ input: 1_000_000, output: null }, 0)
    ).toEqual({
      inputTokensPerRequest: null,
      outputTokensPerRequest: null,
    });
  });

  it("maps model-name patterns deterministically with inferProvider and keeps provider in form state for unsupported models", () => {
    expect(inferProvider("GPT-4o")).toBe("openai");
    expect(inferProvider("o1-mini")).toBe("openai");
    expect(inferProvider("ChatGPT Enterprise")).toBe("openai");
    expect(inferProvider("Claude 3 Opus")).toBe("anthropic");
    expect(inferProvider("Gemini 1.5 Pro")).toBe("google");
    expect(inferProvider("Magistral Medium")).toBe("mistral");
    expect(inferProvider("DeepSeek-V3")).toBe("deepseek");
    expect(inferProvider("Llama 3 70B")).toBe("groq");
    expect(inferProvider("some random model")).toBeNull();

    // Even if AI returned provider: null and modelId: null for "GPT-4o",
    // parseIntakeOutput + intakeLineToDraft preserve provider = "openai" (inferred)
    // and suggest a closest supported OpenAI model while requiring confirmation.
    const unsupportedRaw = {
      lines: [
        {
          label: "Support bot",
          provider: null,
          modelId: null,
          originalModelText: "GPT-4o",
          requestsPerMonth: 40_000,
          inputTokensPerRequest: 2_000,
          outputTokensPerRequest: 500,
          monthlyInputTokens: null,
          monthlyOutputTokens: null,
          taskType: "chat",
          secondaryTasks: null,
          qualityRequirement: "good_enough",
          repeatedPrefixPercent: null,
          batchablePercent: null,
          inferred: {
            provider: false,
            modelId: false,
            requestsPerMonth: false,
            inputTokensPerRequest: false,
            outputTokensPerRequest: false,
            taskType: true,
            qualityRequirement: true,
            repeatedPrefixPercent: false,
            batchablePercent: false,
          },
          notes: "GPT-4o is not in the supported catalog.",
        },
      ],
    };

    const parsed = parseIntakeOutput(JSON.stringify(unsupportedRaw));
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.lines[0].provider).toBe("openai");
    expect(parsed.data.lines[0].inferred.provider).toBe(true);

    const converted = intakeLineToDraft(parsed.data.lines[0], "line-1");
    expect(converted.draft.provider).toBe("openai");
    expect(converted.draft.modelId).toBe("");
    expect(converted.suggestedModelId).toBe("gpt-6.2-sol");
    expect(converted.originalModelText).toBe("GPT-4o");
    expect(converted.origins.provider).toBe("inferred");
    expect(converted.origins.modelId).toBe("inferred");
  });
});

describe("intake rate limiter and Gemini Helium spend cap (lib/limits.ts)", () => {
  it("enforces 5 requests per 10 minutes and 20 per day per IP", () => {
    const limiter = new InMemoryIntakeLimiter({}, 1_000_000);
    const t0 = Date.UTC(2026, 11, 24, 10, 0, 0);

    // 5 allowed in 10 minutes
    for (let i = 0; i < 5; i++) {
      expect(limiter.checkAndReserve("1.2.3.4", t0 + i * 1_000).allowed).toBe(true);
    }
    // 6th within 10 minutes blocked
    const blockedWindow = limiter.checkAndReserve("1.2.3.4", t0 + 60_000);
    expect(blockedWindow.allowed).toBe(false);
    expect(blockedWindow.reason).toBe("ip_window_rate_limit");

    // Advance 11 minutes per burst until hitting 20/day
    for (let burst = 1; burst <= 3; burst++) {
      const base = t0 + burst * 11 * 60_000;
      for (let i = 0; i < 5; i++) {
        expect(limiter.checkAndReserve("1.2.3.4", base + i * 1_000).allowed).toBe(true);
      }
    }
    // 21st request on the same day blocked by daily per-IP limit
    const blockedDaily = limiter.checkAndReserve("1.2.3.4", t0 + 4 * 11 * 60_000);
    expect(blockedDaily.allowed).toBe(false);
    expect(blockedDaily.reason).toBe("ip_daily_rate_limit");
  });

  it("enforces global daily call cap (200) and daily spend cap using Gemini Helium rates ($1.50/$7.50)", () => {
    // 1M input ($1.50) + 100k output ($0.75) = $2.25
    expect(estimateIntakeCostUsd(1_000_000, 100_000)).toBeCloseTo(2.25, 10);

    const t0 = Date.UTC(2026, 11, 24, 12, 0, 0);
    const spendLimiter = new InMemoryIntakeLimiter({ dailySpendCapUsd: 2 }, t0);
    expect(spendLimiter.checkAndReserve("10.0.0.1", t0).allowed).toBe(true);
    spendLimiter.recordCost(estimateIntakeCostUsd(1_000_000, 100_000), t0);

    const blockedSpend = spendLimiter.checkAndReserve("10.0.0.2", t0 + 1_000);
    expect(blockedSpend.allowed).toBe(false);
    expect(blockedSpend.reason).toBe("daily_spend_cap");

    const callLimiter = new InMemoryIntakeLimiter(
      { globalDailyCallCap: 2, ipWindowLimit: 100, ipDailyLimit: 100 },
      t0
    );
    expect(callLimiter.checkAndReserve("10.0.0.1", t0).allowed).toBe(true);
    expect(callLimiter.checkAndReserve("10.0.0.2", t0).allowed).toBe(true);
    const blockedGlobal = callLimiter.checkAndReserve("10.0.0.3", t0);
    expect(blockedGlobal.allowed).toBe(false);
    expect(blockedGlobal.reason).toBe("global_daily_call_cap");
  });
});

describe("POST /api/intake handler with mocked LLM", () => {
  function makeRequest(body: unknown, ip = "203.0.113.10"): Request {
    return new Request("http://localhost/api/intake", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": ip,
      },
      body: JSON.stringify(body),
    });
  }

  it("returns extracted workload lines and records spend when mocked LLM succeeds", async () => {
    const limiter = new InMemoryIntakeLimiter();
    const res = await handleIntakePost(
      makeRequest({ text: "Support bot on Claude Opus, 40k chats/month" }),
      {
        env: {
          NODE_ENV: "test",
          GEMINI_API_KEY: "test-key",
          INTAKE_MODEL: "gemini-helium",
          INTAKE_ENABLED: "true",
        },
        limiter,
        generate: async () => ({
          text: JSON.stringify(makeValidOutput()),
          inputTokens: 400,
          outputTokens: 200,
        }),
      }
    );

    expect(res.status).toBe(200);
    const json = (await res.json()) as IntakeSuccessPayload;
    expect(json.ok).toBe(true);
    expect(json.data.lines[0].modelId).toBe("claude-opus-5-6");
    expect(limiter.getDailySpendUsd()).toBeGreaterThan(0);
  });

  it("falls back cleanly when API key is missing, kill switch is off, LLM fails, times out, or returns invalid output", async () => {
    // Missing API key
    const noKey = await handleIntakePost(makeRequest({ text: "40k chats" }), {
      env: { NODE_ENV: "test" },
      limiter: new InMemoryIntakeLimiter(),
    });
    expect(noKey.status).toBe(503);
    expect(((await noKey.json()) as IntakeErrorPayload).message).toBe(
      INTAKE_FALLBACK_MESSAGE
    );

    // Kill switch off
    const disabled = await handleIntakePost(makeRequest({ text: "40k chats" }), {
      env: { NODE_ENV: "test", GEMINI_API_KEY: "test-key", INTAKE_ENABLED: "false" },
      limiter: new InMemoryIntakeLimiter(),
    });
    expect(disabled.status).toBe(503);
    expect(((await disabled.json()) as IntakeErrorPayload).errorCode).toBe(
      "INTAKE_DISABLED"
    );

    // Upstream LLM error
    const failed = await handleIntakePost(makeRequest({ text: "40k chats" }), {
      env: { NODE_ENV: "test", GEMINI_API_KEY: "test-key" },
      limiter: new InMemoryIntakeLimiter(),
      generate: async () => {
        throw new Error("503 Service Unavailable");
      },
    });
    expect(failed.status).toBe(502);
    expect(((await failed.json()) as IntakeErrorPayload).message).toBe(
      INTAKE_FALLBACK_MESSAGE
    );

    // Timeout via AbortController
    const timedOut = await handleIntakePost(makeRequest({ text: "40k chats" }), {
      env: { NODE_ENV: "test", GEMINI_API_KEY: "test-key" },
      limiter: new InMemoryIntakeLimiter(),
      timeoutMs: 15,
      generate: ({ signal }) =>
        new Promise((_, reject) => {
          signal.addEventListener("abort", () => {
            const err = new Error("Aborted");
            err.name = "AbortError";
            reject(err);
          });
        }),
    });
    expect(timedOut.status).toBe(504);
    expect(((await timedOut.json()) as IntakeErrorPayload).errorCode).toBe("TIMEOUT");

    // Invalid model output (extra field)
    const badOutput = await handleIntakePost(makeRequest({ text: "40k chats" }), {
      env: { NODE_ENV: "test", GEMINI_API_KEY: "test-key" },
      limiter: new InMemoryIntakeLimiter(),
      generate: async () => ({
        text: JSON.stringify({ ...makeValidOutput(), extra: true }),
        inputTokens: 100,
        outputTokens: 50,
      }),
    });
    expect(badOutput.status).toBe(502);
    expect(((await badOutput.json()) as IntakeErrorPayload).errorCode).toBe(
      "INVALID_MODEL_OUTPUT"
    );
  });
});
