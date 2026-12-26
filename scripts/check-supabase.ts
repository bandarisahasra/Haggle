import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal(): void {
  const envPath = resolve(process.cwd(), ".env.local");
  if (!existsSync(envPath)) {
    return;
  }
  const content = readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

async function main() {
  loadEnvLocal();

  const url = process.env.SUPABASE_URL?.trim() ?? "";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";

  let host = "(missing)";
  if (url) {
    try {
      host = new URL(url).host;
    } catch {
      host = "(invalid URL)";
    }
  }

  console.log("SUPABASE_URL host:", host);
  console.log("SUPABASE_URL pathname:", url ? new URL(url).pathname : "(missing)");
  console.log("SUPABASE_SERVICE_ROLE_KEY prefix (first 10 chars):", key.slice(0, 10));

  if (!url || !key) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local.");
  }

  const originUrl = new URL(url).origin;
  console.log("Using normalized origin:", originUrl);

  const supabase = createClient(originUrl, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  const testSlug = `diag-${Date.now()}`;

  console.log("Inserting test row with slug:", testSlug);
  const insertRes = await supabase
    .from("reports")
    .insert({
      slug: testSlug,
      workload: [{ id: "diag-1", modelId: "claude-haiku-5-5" }],
      result: { baselineMonthlySpend: 10, optimizedMonthlySpend: 5 },
      annual_savings: 60,
      monthly_savings: 5,
    })
    .select("id, slug")
    .single();

  console.log("Insert full result:", {
    status: insertRes.status,
    statusText: insertRes.statusText,
    data: insertRes.data,
    error: insertRes.error,
  });

  const readRes = await supabase
    .from("reports")
    .select("id, slug, annual_savings, monthly_savings, created_at")
    .eq("slug", testSlug)
    .maybeSingle();

  console.log("Read full result:", {
    status: readRes.status,
    statusText: readRes.statusText,
    data: readRes.data,
    error: readRes.error,
  });

  const delRes = await supabase.from("reports").delete().eq("slug", testSlug);
  console.log("Cleanup delete status:", delRes.status);

  // Also check raw REST response headers (without logging any secret)
  const rawRestRes = await fetch(`${originUrl}/rest/v1/reports?select=id,slug&limit=1`, {
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
    },
  });
  console.log("Raw REST GET status:", rawRestRes.status, rawRestRes.statusText);
  console.log("Raw REST GET server:", rawRestRes.headers.get("server"));
  console.log("Raw REST GET content-type:", rawRestRes.headers.get("content-type"));
  console.log("Raw REST GET body:", (await rawRestRes.text()).slice(0, 300));
}

main().catch((err) => {
  console.error("Diagnostic failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
