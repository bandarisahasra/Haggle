import { describe, expect, it } from "vitest";
import {
  calculateBaselineCost,
  calculateLineBaselineCost,
  optimizeWorkload,
  optimizeWorkloadLine,
  resolveTokenRates,
  type WorkloadLine,
} from "./engine";
import { ALL_MODEL_IDS, MODEL_PRICING, type ModelId } from "./pricing";
import {
  MINIMUM_TIER_BY_TASK,
  MODEL_TIERS,
  REASONING_EFFORT_NOTE,
  TIER_BANDS,
  UNRECOMMENDED_MODEL_IDS,
  getMaxAllowedTier,
  getModelTier,
  isRatedModel,
  modelMeetsQuality,
} from "./tiers";

describe("pricing catalog and MODEL_TIERS.md alignment", () => {
  it("matches verified flags, checkedAt dates, and model additions/removals from PRICING_SOURCES.md", () => {
    // Anthropic: 5.6 added, 5.5 retained, all verified 2026-12-22
    expect(MODEL_PRICING["claude-opus-5-6"].verified).toBe(true);
    expect(MODEL_PRICING["claude-sonnet-5-6"].verified).toBe(true);
    expect(MODEL_PRICING["claude-opus-5-5"].verified).toBe(true);
    expect(MODEL_PRICING["claude-sonnet-5-5"].verified).toBe(true);
    expect(MODEL_PRICING["claude-haiku-5-5"].verified).toBe(true);
    expect(MODEL_PRICING["claude-opus-5-6"].standard).toEqual(
      MODEL_PRICING["claude-opus-5-5"].standard
    );
    expect(MODEL_PRICING["claude-sonnet-5-6"].standard).toEqual(
      MODEL_PRICING["claude-sonnet-5-5"].standard
    );
    expect(MODEL_PRICING["claude-opus-5-6"].checkedAt).toBe("2026-12-22");
    expect(MODEL_PRICING["claude-haiku-5-5"].cache?.longContextReadPerMillion).toBe(0.05);
    expect(MODEL_PRICING["claude-haiku-5-5"].cache?.longContextWritePerMillion).toBe(0.625);

    // OpenAI: official URL set, short-context + cache verified, batch still TO VERIFY
    expect(MODEL_PRICING["gpt-6.3-astra"].sourceUrl).toBe(
      "https://developers.openai.com/api/docs/pricing"
    );
    expect(MODEL_PRICING["gpt-6.3-astra"].standardVerified).toBe(true);
    expect(MODEL_PRICING["gpt-6.3-astra"].cache?.verified).toBe(true);
    expect(MODEL_PRICING["gpt-6.3-astra"].longContext).toEqual({
      thresholdInputTokens: 272_000,
      inputPerMillion: 16.0,
      outputPerMillion: 80.0,
      verified: true,
    });
    expect(MODEL_PRICING["gpt-6.3-astra"].batch?.verified).toBe(false);
    expect(MODEL_PRICING["gpt-6.3-astra"].verified).toBe(false);
    expect(MODEL_PRICING["gpt-6.2-sol"].longContext?.verified).toBe(false);
    expect(MODEL_PRICING["gpt-6-luna"].longContext?.verified).toBe(false);

    // Google: all verified 2026-12-22
    expect(MODEL_PRICING["gemini-4-carbon"].verified).toBe(true);
    expect(MODEL_PRICING["gemini-helium"].verified).toBe(true);
    expect(MODEL_PRICING["gemini-3.5-flash-lite"].verified).toBe(true);
    expect(MODEL_PRICING["gemini-4-carbon"].cache?.writePerMillion).toBeUndefined();

    // Mistral: keep only Large 4, 5 Flash, 5 Nano; remove Medium 3.5, Small 4, Ministral 3B
    expect("mistral-medium-3.5" in MODEL_PRICING).toBe(false);
    expect("mistral-small-4" in MODEL_PRICING).toBe(false);
    expect("ministral-3-3b" in MODEL_PRICING).toBe(false);
    expect(MODEL_PRICING["mistral-large-4"].standardVerified).toBe(true);
    expect(MODEL_PRICING["mistral-large-4"].cache?.verified).toBe(true);
    expect(MODEL_PRICING["mistral-large-4"].batch?.verified).toBe(false);
    expect(MODEL_PRICING["mistral-5-flash"].standard).toEqual({
      inputPerMillion: 0.21,
      outputPerMillion: 0.6,
    });
    expect(MODEL_PRICING["mistral-5-flash"].cache?.readPerMillion).toBe(0.025);
    expect(MODEL_PRICING["mistral-5-flash"].cache?.verified).toBe(true);
    expect(MODEL_PRICING["mistral-5-flash"].batch?.verified).toBe(false);
    expect(MODEL_PRICING["mistral-5-nano"].standard).toEqual({
      inputPerMillion: 0.105,
      outputPerMillion: 0.3,
    });
    expect(MODEL_PRICING["mistral-5-nano"].cache?.readPerMillion).toBe(0.0125);
    expect(MODEL_PRICING["mistral-5-nano"].cache?.verified).toBe(true);
    expect(MODEL_PRICING["mistral-5-nano"].batch?.verified).toBe(false);

    // DeepSeek: verified 2026-12-22, no batch discount on page
    expect(MODEL_PRICING["deepseek-v4-pro"].verified).toBe(true);
    expect(MODEL_PRICING["deepseek-flash"].verified).toBe(true);
    expect(MODEL_PRICING["deepseek-v4-pro"].batch).toBeUndefined();
    expect(MODEL_PRICING["deepseek-flash"].batch).toBeUndefined();

    // Groq candidates still TO VERIFY
    expect(MODEL_PRICING["llama-3.1-8b-instant"].verified).toBe(false);
    expect(MODEL_PRICING["llama-3.1-8b-instant"].cache).toBeUndefined();
  });

  it("matches every model score and tier band (50 / 30 / 20) from MODEL_TIERS.md", () => {
    expect(TIER_BANDS).toEqual({ tier1Min: 50, tier2Min: 30, tier3Min: 20 });

    for (const modelId of ALL_MODEL_IDS) {
      expect(MODEL_TIERS[modelId]).toBeDefined();
    }

    // Tier 1 (>= 50)
    expect(getModelTier("claude-opus-5-6")).toBe(1);
    expect(MODEL_TIERS["claude-opus-5-6"].indexScore).toBe(65);
    expect(getModelTier("gpt-6.3-astra")).toBe(1);
    expect(getModelTier("claude-sonnet-5-6")).toBe(1);
    expect(MODEL_TIERS["claude-sonnet-5-6"].indexScore).toBe(59);
    expect(getModelTier("gemini-4-carbon")).toBe(1);
    expect(getModelTier("gemini-helium")).toBe(1);
    expect(getModelTier("claude-opus-5-5")).toBe(1);
    expect(getModelTier("gpt-6.2-sol")).toBe(1);
    expect(getModelTier("claude-sonnet-5-5")).toBe(1);
    expect(MODEL_TIERS["claude-sonnet-5-5"].indexScore).toBe(52);

    // Tier 2 (30-49)
    expect(getModelTier("deepseek-flash")).toBe(2);
    expect(getModelTier("mistral-5-flash")).toBe(2);
    expect(getModelTier("claude-haiku-5-5")).toBe(2);
    expect(getModelTier("mistral-5-nano")).toBe(2);

    // Tier 3 (20-29)
    expect(getModelTier("gpt-6-luna")).toBe(3);
    expect(getModelTier("mistral-large-4")).toBe(3);

    // Removed Mistral models
    expect("mistral-medium-3.5" in MODEL_TIERS).toBe(false);
    expect("mistral-small-4" in MODEL_TIERS).toBe(false);
    expect("ministral-3-3b" in MODEL_TIERS).toBe(false);

    // Not recommended (< 20)
    expect(getModelTier("gemini-3.5-flash-lite")).toBe("not_recommended");
    expect(MODEL_TIERS["gemini-3.5-flash-lite"].indexScore).toBe(12);
    expect(isRatedModel("gemini-3.5-flash-lite")).toBe(false);

    // Unrated (no score)
    expect(getModelTier("deepseek-v4-pro")).toBe("unrated");
    expect(isRatedModel("deepseek-v4-pro")).toBe(false);
    expect(getModelTier("llama-3.1-8b-instant")).toBe("unrated");
    expect(UNRECOMMENDED_MODEL_IDS).toContain("gemini-3.5-flash-lite");
    expect(UNRECOMMENDED_MODEL_IDS).toContain("deepseek-v4-pro");
    expect(UNRECOMMENDED_MODEL_IDS).toContain("llama-3.1-8b-instant");
  });

  it("encodes the exact minimum tier table by task type and quality requirement", () => {
    expect(MINIMUM_TIER_BY_TASK).toEqual({
      chat: { must_stay_frontier: 1, good_enough: 2, cheapest: 3 },
      classification: { must_stay_frontier: 1, good_enough: 3, cheapest: 3 },
      summarisation: { must_stay_frontier: 1, good_enough: 2, cheapest: 3 },
      code: { must_stay_frontier: 1, good_enough: 2, cheapest: 2 },
      rag: { must_stay_frontier: 1, good_enough: 2, cheapest: 3 },
      agentic: { must_stay_frontier: 1, good_enough: 2, cheapest: 2 },
    });

    expect(getMaxAllowedTier("good_enough", "classification")).toBe(3);
    expect(getMaxAllowedTier("cheapest", "code")).toBe(2);
    expect(getMaxAllowedTier("cheapest", "agentic")).toBe(2);

    // Tier 3 qualifies for classification/good_enough but NOT code/cheapest
    expect(modelMeetsQuality("gpt-6-luna", "good_enough", "classification")).toBe(true);
    expect(modelMeetsQuality("gpt-6-luna", "cheapest", "code")).toBe(false);
    expect(modelMeetsQuality("gpt-6-luna", "cheapest", "agentic")).toBe(false);

    // Not-recommended and unrated models never qualify as replacements
    expect(modelMeetsQuality("gemini-3.5-flash-lite", "cheapest", "classification")).toBe(false);
    expect(modelMeetsQuality("deepseek-v4-pro", "cheapest", "chat")).toBe(false);
    expect(modelMeetsQuality("llama-3.1-8b-instant", "cheapest", "chat")).toBe(false);
  });
});

describe("baseline monthly cost engine (Stage 1)", () => {
  it("calculates standard monthly cost for Claude Haiku 5.5", () => {
    const result = calculateLineBaselineCost({
      id: "ticket-tagging",
      label: "Nightly ticket tagging",
      modelId: "claude-haiku-5-5",
      requestsPerMonth: 200_000,
      inputTokensPerRequest: 1_000,
      outputTokensPerRequest: 200,
    });

    expect(result.pricingTier).toBe("standard");
    expect(result.totalInputTokens).toBe(200_000_000);
    expect(result.totalOutputTokens).toBe(40_000_000);
    expect(result.inputCost).toBeCloseTo(20, 10);
    expect(result.outputCost).toBeCloseTo(20, 10);
    expect(result.monthlyCost).toBeCloseTo(40, 10);
    expect(result.assumptions).toEqual([]);
  });

  it("calculates standard monthly cost for Claude Sonnet 5.5 and Opus 5.5", () => {
    const sonnet = calculateLineBaselineCost({
      id: "support-chat",
      modelId: "claude-sonnet-5-5",
      requestsPerMonth: 40_000,
      inputTokensPerRequest: 2_500,
      outputTokensPerRequest: 500,
    });

    expect(sonnet.pricingTier).toBe("standard");
    expect(sonnet.inputCost).toBeCloseTo(200, 10);
    expect(sonnet.outputCost).toBeCloseTo(200, 10);
    expect(sonnet.monthlyCost).toBeCloseTo(400, 10);

    const opus = calculateLineBaselineCost({
      id: "complex-analysis",
      modelId: "claude-opus-5-5",
      requestsPerMonth: 10_000,
      inputTokensPerRequest: 4_000,
      outputTokensPerRequest: 1_000,
    });

    expect(opus.pricingTier).toBe("standard");
    expect(opus.inputCost).toBeCloseTo(160, 10);
    expect(opus.outputCost).toBeCloseTo(200, 10);
    expect(opus.monthlyCost).toBeCloseTo(360, 10);
  });

  it("keeps Haiku 5.5 on standard rates at exactly 100,000 input tokens", () => {
    const result = calculateLineBaselineCost({
      id: "boundary-exact",
      modelId: "claude-haiku-5-5",
      requestsPerMonth: 10,
      inputTokensPerRequest: 100_000,
      outputTokensPerRequest: 1_000,
    });

    expect(result.pricingTier).toBe("standard");
    expect(result.appliedRates).toEqual({
      inputPerMillion: 0.1,
      outputPerMillion: 0.5,
    });
    expect(result.inputCost).toBeCloseTo(0.1, 10);
    expect(result.outputCost).toBeCloseTo(0.005, 10);
    expect(result.monthlyCost).toBeCloseTo(0.105, 10);
  });

  it("switches Haiku 5.5 to long-context rates above 100,000 input tokens", () => {
    const result = calculateLineBaselineCost({
      id: "boundary-over",
      modelId: "claude-haiku-5-5",
      requestsPerMonth: 100,
      inputTokensPerRequest: 100_001,
      outputTokensPerRequest: 1_000,
    });

    expect(result.pricingTier).toBe("long_context");
    expect(result.appliedRates).toEqual({
      inputPerMillion: 0.5,
      outputPerMillion: 2.5,
    });
    expect(result.inputCost).toBeCloseTo(5.00005, 10);
    expect(result.outputCost).toBeCloseTo(0.25, 10);
    expect(result.monthlyCost).toBeCloseTo(5.25005, 10);
    expect(result.assumptions).toHaveLength(1);
    expect(result.assumptions[0]).toContain("long-context tier");
  });

  it("applies OpenAI long-context rates to the whole request above 272,000 input tokens", () => {
    const exact = calculateLineBaselineCost({
      id: "openai-exact",
      modelId: "gpt-6.3-astra",
      requestsPerMonth: 10,
      inputTokensPerRequest: 272_000,
      outputTokensPerRequest: 1_000,
    });
    expect(exact.pricingTier).toBe("standard");
    expect(exact.appliedRates).toEqual({
      inputPerMillion: 8.0,
      outputPerMillion: 40.0,
    });

    const over = calculateLineBaselineCost({
      id: "openai-over",
      modelId: "gpt-6.3-astra",
      requestsPerMonth: 10,
      inputTokensPerRequest: 272_001,
      outputTokensPerRequest: 1_000,
    });
    expect(over.pricingTier).toBe("long_context");
    expect(over.appliedRates).toEqual({
      inputPerMillion: 16.0,
      outputPerMillion: 80.0,
    });
    expect(over.inputCost).toBeCloseTo((2_720_010 / 1_000_000) * 16, 10);
    expect(over.outputCost).toBeCloseTo((10_000 / 1_000_000) * 80, 10);
  });

  it("keeps Sonnet 5.5 and Opus 5.5 on standard rates above 100,000 input tokens", () => {
    const sonnetRates = resolveTokenRates(MODEL_PRICING["claude-sonnet-5-5"], 150_000);
    const opusRates = resolveTokenRates(MODEL_PRICING["claude-opus-5-5"], 150_000);

    expect(sonnetRates.tier).toBe("standard");
    expect(sonnetRates.rates).toEqual({ inputPerMillion: 2.0, outputPerMillion: 10.0 });

    expect(opusRates.tier).toBe("standard");
    expect(opusRates.rates).toEqual({ inputPerMillion: 4.0, outputPerMillion: 20.0 });
  });

  it("sums multiple workload lines and annualizes the baseline spend", () => {
    const lines: WorkloadLine[] = [
      {
        id: "line-haiku",
        modelId: "claude-haiku-5-5",
        requestsPerMonth: 200_000,
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 200,
      },
      {
        id: "line-sonnet",
        modelId: "claude-sonnet-5-5",
        requestsPerMonth: 40_000,
        inputTokensPerRequest: 2_500,
        outputTokensPerRequest: 500,
      },
      {
        id: "line-opus",
        modelId: "claude-opus-5-5",
        requestsPerMonth: 10_000,
        inputTokensPerRequest: 4_000,
        outputTokensPerRequest: 1_000,
      },
    ];

    const summary = calculateBaselineCost(lines);

    expect(summary.lines).toHaveLength(3);
    expect(summary.baselineMonthlySpend).toBeCloseTo(800, 10);
    expect(summary.annualizedBaselineSpend).toBeCloseTo(9_600, 10);
    expect(summary.assumptions.length).toBeGreaterThanOrEqual(2);
  });

  it("handles empty workloads and zero-volume lines", () => {
    const empty = calculateBaselineCost([]);
    expect(empty.baselineMonthlySpend).toBe(0);
    expect(empty.annualizedBaselineSpend).toBe(0);
    expect(empty.lines).toEqual([]);

    const zeroRequests = calculateLineBaselineCost({
      id: "idle",
      modelId: "claude-opus-5-5",
      requestsPerMonth: 0,
      inputTokensPerRequest: 500,
      outputTokensPerRequest: 200,
    });
    expect(zeroRequests.monthlyCost).toBe(0);

    const zeroOutput = calculateLineBaselineCost({
      id: "input-only",
      modelId: "claude-sonnet-5-5",
      requestsPerMonth: 1_000,
      inputTokensPerRequest: 1_000,
      outputTokensPerRequest: 0,
    });
    expect(zeroOutput.inputCost).toBeCloseTo(2, 10);
    expect(zeroOutput.outputCost).toBe(0);
    expect(zeroOutput.monthlyCost).toBeCloseTo(2, 10);
  });

  it("rejects unknown models and negative or non-finite values", () => {
    expect(() =>
      calculateLineBaselineCost({
        id: "bad-model",
        modelId: "unknown-model" as ModelId,
        requestsPerMonth: 10,
        inputTokensPerRequest: 100,
        outputTokensPerRequest: 100,
      })
    ).toThrow(/Unknown model ID/);

    expect(() =>
      calculateLineBaselineCost({
        id: "neg-requests",
        modelId: "claude-haiku-5-5",
        requestsPerMonth: -1,
        inputTokensPerRequest: 100,
        outputTokensPerRequest: 100,
      })
    ).toThrow(/requestsPerMonth/);

    expect(() =>
      calculateLineBaselineCost({
        id: "nan-input",
        modelId: "claude-haiku-5-5",
        requestsPerMonth: 10,
        inputTokensPerRequest: Number.NaN,
        outputTokensPerRequest: 100,
      })
    ).toThrow(/inputTokensPerRequest/);

    expect(() =>
      calculateLineBaselineCost({
        id: "inf-output",
        modelId: "claude-haiku-5-5",
        requestsPerMonth: 10,
        inputTokensPerRequest: 100,
        outputTokensPerRequest: Number.POSITIVE_INFINITY,
      })
    ).toThrow(/outputTokensPerRequest/);
  });
});

describe("optimization cost engine (Stage 2)", () => {
  it("never double-counts savings across downgrade/routing, caching, batch, and committed discount", () => {
    const result = optimizeWorkloadLine(
      {
        id: "support-bot",
        modelId: "claude-opus-5-6",
        requestsPerMonth: 100_000,
        inputTokensPerRequest: 1_000, // 100M total input tokens
        outputTokensPerRequest: 200, // 20M total output tokens
        taskType: "chat",
        qualityRequirement: "cheapest",
        repeatedPrefixShare: 0.5, // 50M repeated prefix tokens
        batchableShare: 0.4, // 40% batchable
      },
      {
        allowedModelIds: [
          "claude-opus-5-6",
          "claude-sonnet-5-6",
          "claude-haiku-5-5",
        ],
        cacheHitRate: 0.9,
        committedDiscountRate: 0.2,
      }
    );

    // Baseline on Opus 5.6: $400 in + $400 out = $800
    expect(result.baselineMonthlyCost).toBeCloseTo(800, 10);

    // Step (a): Opus 5.6 (index 65) -> Sonnet 5.6 (index 59, within 20 pts, $400/mo)
    // Haiku 5.5 (index 34, 31 pts weaker, $20/mo) is shown separately as maxSavingsOption.
    expect(result.modelStrategy).toBe("downgrade");
    expect(result.primaryModelId).toBe("claude-sonnet-5-6");
    expect(result.savings.downgrade).toBeCloseTo(400, 10);
    expect(result.savings.routing).toBe(0);
    expect(result.costAfterModelStrategy).toBeCloseTo(400, 10);
    expect(result.maxSavingsOption?.modelId).toBe("claude-haiku-5-5");

    // Step (b): Prompt caching on SONNET 5.6 (primary recommendation):
    //   effective cache rate = 0.9 * $0.10 + 0.1 * $2.50 = $0.34 / M
    //   50M prefix tokens * ($2.00 - $0.34) = $83.00
    expect(result.savings.caching).toBeCloseTo(83, 10);
    expect(result.costAfterCaching).toBeCloseTo(317, 10);

    // Step (c): Batch pricing on POST-CACHING cost ($317):
    //   $317 * 0.4 * 0.5 = $63.40
    expect(result.savings.batch).toBeCloseTo(63.4, 10);
    expect(result.optimizedMonthlyCost).toBeCloseTo(253.6, 10);

    // Step (d): Flat 20% committed discount applied to post-batch cost ($253.60)
    expect(result.savings.committedCapacity).toBeCloseTo(50.72, 10);
    expect(result.monthlyCostWithCommitted).toBeCloseTo(202.88, 10);

    const sumListSavings =
      result.savings.downgrade +
      result.savings.routing +
      result.savings.caching +
      result.savings.batch;
    expect(result.listPriceMonthlySavings).toBeCloseTo(sumListSavings, 10);
    expect(result.baselineMonthlyCost - result.optimizedMonthlyCost).toBeCloseTo(
      sumListSavings,
      10
    );
    expect(
      result.baselineMonthlyCost - result.monthlyCostWithCommitted
    ).toBeCloseTo(sumListSavings + result.savings.committedCapacity, 10);
  });

  it("picks routing over downgrade for chat/good_enough when a rated tier 3 model handles easy traffic", () => {
    const result = optimizeWorkloadLine(
      {
        id: "support-chat",
        modelId: "claude-sonnet-5-6",
        requestsPerMonth: 100_000,
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 200,
        taskType: "chat",
        qualityRequirement: "good_enough", // allows tier <= 2; routes 40% easy to tier 3
      },
      {
        allowedModelIds: ["claude-sonnet-5-6", "gpt-6-luna"],
      }
    );

    expect(result.modelStrategy).toBe("routing");
    expect(result.primaryModelId).toBe("claude-sonnet-5-6");
    expect(result.routedModelId).toBe("gpt-6-luna");
    expect(result.savings.downgrade).toBe(0);
    expect(result.savings.routing).toBeCloseTo(152, 10);
    expect(result.optimizedMonthlyCost).toBeCloseTo(248, 10);
  });

  it("never downgrades or routes to tier 3 for code and agentic tasks", () => {
    const codeResult = optimizeWorkloadLine(
      {
        id: "code-gen",
        modelId: "claude-sonnet-5-6",
        requestsPerMonth: 10_000,
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 500,
        taskType: "code",
        qualityRequirement: "cheapest",
      },
      {
        allowedModelIds: ["claude-sonnet-5-6", "gpt-6-luna", "mistral-large-4"],
      }
    );

    expect(codeResult.modelStrategy).toBe("none");
    expect(codeResult.primaryModelId).toBe("claude-sonnet-5-6");
    expect(codeResult.routedModelId).toBeUndefined();

    const agenticResult = optimizeWorkloadLine(
      {
        id: "agent-loop",
        modelId: "claude-sonnet-5-6",
        requestsPerMonth: 10_000,
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 500,
        taskType: "agentic",
        qualityRequirement: "cheapest",
      },
      {
        allowedModelIds: ["claude-sonnet-5-6", "gpt-6-luna"],
      }
    );

    expect(agenticResult.modelStrategy).toBe("none");
    expect(agenticResult.primaryModelId).toBe("claude-sonnet-5-6");
    expect(agenticResult.routedModelId).toBeUndefined();
  });

  it("allows tier 3 downgrade for classification when quality is good_enough", () => {
    const result = optimizeWorkloadLine(
      {
        id: "classify-good-enough",
        modelId: "claude-sonnet-5-6",
        requestsPerMonth: 10_000,
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 200,
        taskType: "classification",
        qualityRequirement: "good_enough",
      },
      {
        allowedModelIds: ["claude-sonnet-5-6", "gpt-6-luna"],
      }
    );

    expect(result.modelStrategy).toBe("downgrade");
    expect(result.primaryModelId).toBe("gpt-6-luna");
    expect(result.savings.downgrade).toBeGreaterThan(0);
  });

  it("never recommends not_recommended or unrated models as replacements, but allows them as current models", () => {
    // Llama 3.1 8B ($0.05/$0.08, unrated) and Gemini 3.5 Flash-Lite (not_recommended)
    // must never replace Opus 5.6; among rated models, Opus 5.6 (index 65) has no
    // other model within 20 points here, so it falls back to Mistral 5 Nano (index 33, cheapest eligible).
    const result = optimizeWorkloadLine(
      {
        id: "exclude-unrecommended",
        modelId: "claude-opus-5-6",
        requestsPerMonth: 10_000,
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 500,
        taskType: "chat",
        qualityRequirement: "cheapest",
      },
      {
        allowedModelIds: [
          "claude-opus-5-6",
          "mistral-5-nano",
          "llama-3.1-8b-instant",
          "gemini-3.5-flash-lite",
          "deepseek-v4-pro",
        ],
      }
    );

    expect(result.modelStrategy).toBe("downgrade");
    expect(result.primaryModelId).toBe("mistral-5-nano");
    expect(result.reason).toContain("No eligible model scored within 20 index points");
    expect(result.routedModelId).toBeUndefined();

    // Not-recommended model remains selectable as the user's current model
    const currentNotRec = optimizeWorkloadLine(
      {
        id: "current-not-rec",
        modelId: "gemini-3.5-flash-lite",
        requestsPerMonth: 10_000,
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 500,
        taskType: "chat",
        qualityRequirement: "good_enough",
      },
      {
        allowedModelIds: ["gemini-3.5-flash-lite", "claude-haiku-5-5"],
      }
    );
    // Gemini 3.5 Flash-Lite: 10M * $0.30 + 5M * $2.50 = $15.50; Haiku 5.5: $3.50
    expect(currentNotRec.baselineMonthlyCost).toBeCloseTo(15.5, 10);
    expect(currentNotRec.modelStrategy).toBe("downgrade");
    expect(currentNotRec.primaryModelId).toBe("claude-haiku-5-5");

    // Unrated model also remains selectable as the user's current model
    const currentUnrated = optimizeWorkloadLine(
      {
        id: "current-unrated",
        modelId: "deepseek-v4-pro",
        requestsPerMonth: 10_000,
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 500,
        taskType: "chat",
        qualityRequirement: "good_enough",
      },
      {
        allowedModelIds: ["deepseek-v4-pro", "mistral-5-flash"],
      }
    );
    // deepseek-v4-pro: 10M * $1.32 + 5M * $3.96 = $33.00; Mistral 5 Flash: $5.10
    expect(currentUnrated.baselineMonthlyCost).toBeCloseTo(33, 10);
    expect(currentUnrated.modelStrategy).toBe("downgrade");
    expect(currentUnrated.primaryModelId).toBe("mistral-5-flash");
  });

  it("does not route away when qualityRequirement is must_stay_frontier", () => {
    const result = optimizeWorkloadLine(
      {
        id: "frontier-agent",
        modelId: "claude-opus-5-6",
        requestsPerMonth: 10_000,
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 500,
        taskType: "agentic",
        qualityRequirement: "must_stay_frontier",
      },
      {
        allowedModelIds: ["claude-opus-5-6", "claude-haiku-5-5"],
      }
    );

    expect(result.modelStrategy).toBe("none");
    expect(result.primaryModelId).toBe("claude-opus-5-6");
    expect(result.savings.downgrade).toBe(0);
    expect(result.savings.routing).toBe(0);
  });

  it("switches to the cheapest Tier 1 model when must_stay_frontier allows it", () => {
    const result = optimizeWorkloadLine(
      {
        id: "frontier-code",
        modelId: "claude-opus-5-6",
        requestsPerMonth: 10_000,
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 500,
        taskType: "code",
        qualityRequirement: "must_stay_frontier",
      },
      {
        allowedModelIds: [
          "claude-opus-5-6",
          "gemini-4-carbon",
          "gemini-helium",
          "gpt-6.2-sol",
          "deepseek-v4-pro",
        ],
      }
    );

    // gemini-helium ($1.50/$7.50) is now Tier 1 (55 xhigh), cheaper than gpt-6.2-sol ($2/$10)
    expect(result.modelStrategy).toBe("downgrade");
    expect(result.primaryModelId).toBe("gemini-helium");
    expect(result.savings.downgrade).toBeGreaterThan(0);
    expect(result.savings.routing).toBe(0);
  });

  it("uses implicit caching (no write penalty) for Gemini Carbon and skips caching on Haiku >100K", () => {
    const gemini = optimizeWorkloadLine(
      {
        id: "gemini-rag",
        modelId: "gemini-4-carbon",
        requestsPerMonth: 10_000,
        inputTokensPerRequest: 10_000,
        outputTokensPerRequest: 500,
        qualityRequirement: "must_stay_frontier",
        repeatedPrefixShare: 0.6,
        batchableShare: 0,
      },
      {
        allowedModelIds: ["gemini-4-carbon"],
      }
    );

    expect(gemini.savings.caching).toBeCloseTo(228, 10);
    expect(gemini.optimizedMonthlyCost).toBeCloseTo(272, 10);

    const haikuLong = optimizeWorkloadLine(
      {
        id: "haiku-long-ctx",
        modelId: "claude-haiku-5-5",
        requestsPerMonth: 100,
        inputTokensPerRequest: 120_000,
        outputTokensPerRequest: 1_000,
        qualityRequirement: "cheapest",
        repeatedPrefixShare: 0.5,
      },
      {
        allowedModelIds: ["claude-haiku-5-5"],
      }
    );

    expect(haikuLong.savings.caching).toBe(0);
    expect(
      haikuLong.assumptions.some((note) => note.includes("long-context cache rates"))
    ).toBe(true);
  });

  it("skips missing batch discounts (DeepSeek) and missing cache pricing (Groq) without inventing prices", () => {
    const deepseek = optimizeWorkloadLine(
      {
        id: "ds-batch",
        modelId: "deepseek-v4-pro",
        requestsPerMonth: 10_000,
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 500,
        qualityRequirement: "cheapest",
        batchableShare: 1.0,
      },
      {
        allowedModelIds: ["deepseek-v4-pro"],
      }
    );
    expect(deepseek.savings.batch).toBe(0);
    expect(
      deepseek.assumptions.some((note) => note.includes("no batch discount"))
    ).toBe(true);

    const groq = optimizeWorkloadLine(
      {
        id: "groq-cache",
        modelId: "llama-3.1-8b-instant",
        requestsPerMonth: 10_000,
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 500,
        qualityRequirement: "cheapest",
        repeatedPrefixShare: 0.8,
      },
      {
        allowedModelIds: ["llama-3.1-8b-instant"],
      }
    );
    expect(groq.savings.caching).toBe(0);
    expect(
      groq.assumptions.some((note) => note.includes("no cache pricing"))
    ).toBe(true);
  });

  it("aggregates multi-line optimization results, separates the 20% committed discount, and states reasoning effort assumption", () => {
    const summary = optimizeWorkload(
      [
        {
          id: "line-1",
          modelId: "claude-opus-5-6",
          requestsPerMonth: 50_000,
          inputTokensPerRequest: 1_000,
          outputTokensPerRequest: 200,
          taskType: "chat",
          qualityRequirement: "cheapest",
          repeatedPrefixShare: 0.5,
          batchableShare: 0.5,
        },
        {
          id: "line-2",
          modelId: "gemini-helium",
          requestsPerMonth: 20_000,
          inputTokensPerRequest: 2_000,
          outputTokensPerRequest: 500,
          taskType: "summarisation",
          qualityRequirement: "good_enough",
          repeatedPrefixShare: 0.25,
          batchableShare: 1.0,
        },
      ],
      {
        allowedModelIds: [
          "claude-opus-5-6",
          "claude-haiku-5-5",
          "gemini-helium",
        ],
      }
    );

    const totalListSavings =
      summary.savingsByLever.downgrade +
      summary.savingsByLever.routing +
      summary.savingsByLever.caching +
      summary.savingsByLever.batch;

    expect(summary.listPriceMonthlySavings).toBeCloseTo(totalListSavings, 10);
    expect(summary.annualSavings).toBeCloseTo(summary.listPriceMonthlySavings * 12, 10);
    expect(summary.committedCapacityMonthlySavings).toBeCloseTo(
      summary.optimizedMonthlySpend * 0.2,
      10
    );
    expect(summary.monthlySpendWithCommitted).toBeCloseTo(
      summary.optimizedMonthlySpend - summary.committedCapacityMonthlySavings,
      10
    );
    expect(summary.annualSavingsWithCommitted).toBeCloseTo(
      summary.totalMonthlySavingsWithCommitted * 12,
      10
    );
    expect(summary.assumptions).toContain(REASONING_EFFORT_NOTE);
  });

  it("returns up to three eligible model options with price, tier, and trade-offs, and tracks unverified pricing", () => {
    const result = optimizeWorkload(
      [
        {
          id: "frontier-line",
          modelId: "claude-opus-5-6",
          requestsPerMonth: 10_000,
          inputTokensPerRequest: 1_000,
          outputTokensPerRequest: 500,
          taskType: "code",
          qualityRequirement: "must_stay_frontier",
        },
        {
          id: "chat-line",
          modelId: "gpt-6.3-astra",
          requestsPerMonth: 10_000,
          inputTokensPerRequest: 1_000,
          outputTokensPerRequest: 500,
          taskType: "chat",
          qualityRequirement: "cheapest",
        },
      ],
      {
        allowedModelIds: [
          "claude-opus-5-6",
          "gpt-6.3-astra",
          "gpt-6.2-sol",
          "gemini-helium",
          "gemini-4-carbon",
          "mistral-5-nano",
          "gpt-6-luna",
          "gemini-3.5-flash-lite", // not_recommended -> must not appear in topOptions
          "deepseek-v4-pro", // unrated -> must not appear in topOptions
        ],
      }
    );

    const frontierLine = result.lines[0];
    expect(frontierLine.topOptions).toHaveLength(3);
    // Cheapest Tier 1 options: gemini-helium ($52.50), gpt-6.2-sol ($70), claude-opus-5-6 ($140, wins tie as current over gemini-4-carbon)
    expect(frontierLine.topOptions.map((o) => o.modelId)).toEqual([
      "gemini-helium",
      "gpt-6.2-sol",
      "claude-opus-5-6",
    ]);
    expect(frontierLine.topOptions.every((o) => o.qualityTier === 1)).toBe(true);
    expect(frontierLine.topOptions[0].isRecommended).toBe(true);
    expect(frontierLine.topOptions[0].tradeOff.length).toBeGreaterThan(10);

    // Unrecommended / unrated models excluded from topOptions
    const chatLine = result.lines[1];
    expect(chatLine.topOptions).toHaveLength(3);
    expect(chatLine.topOptions.map((o) => o.modelId)).not.toContain(
      "gemini-3.5-flash-lite"
    );
    expect(chatLine.topOptions.map((o) => o.modelId)).not.toContain("deepseek-v4-pro");

    // Totals match sum of lines
    expect(result.baselineMonthlySpend).toBeCloseTo(
      result.lines.reduce((s, l) => s + l.baselineMonthlyCost, 0),
      10
    );
    expect(result.optimizedMonthlySpend).toBeCloseTo(
      result.lines.reduce((s, l) => s + l.optimizedMonthlyCost, 0),
      10
    );
    expect(result.annualSavings).toBeCloseTo(result.listPriceMonthlySavings * 12, 10);

    // OpenAI models are not fully verified (batch TO VERIFY)
    expect(result.unverifiedModelsUsed).toContain("gpt-6.3-astra");
    expect(result.unverifiedModelsUsed).toContain("gpt-6.2-sol");
    expect(result.unverifiedModelsUsed).not.toContain("claude-opus-5-6");
    expect(result.unverifiedModelsUsed).not.toContain("gemini-helium");
  });

  it("makes primary recommendation match topOptions[0] (<=20 index pts) and exposes maxSavingsOption (>20 pts weaker) with warnings", () => {
    // Case 1: Models within 20 points exist -> primary is cheapest within 20 pts (gemini-helium, index 55, $525/mo)
    // and matches topOptions[0]. Cheaper >20pt model (mistral-5-nano, index 33, $255/mo) is shown separately
    // as maxSavingsOption with quality-gap (>15pt) and large-change (>90%) warnings.
    const withProximity = optimizeWorkloadLine(
      {
        id: "big-switch",
        modelId: "claude-opus-5-6",
        requestsPerMonth: 100_000,
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 500,
        taskType: "chat",
        qualityRequirement: "cheapest",
      },
      {
        allowedModelIds: [
          "claude-opus-5-6",
          "gemini-helium",
          "gpt-6.2-sol",
          "claude-sonnet-5-5",
          "mistral-5-nano",
          "gpt-6-luna",
        ],
      }
    );

    expect(withProximity.modelStrategy).toBe("downgrade");
    expect(withProximity.primaryModelId).toBe(withProximity.topOptions[0].modelId);
    expect(withProximity.primaryModelId).toBe("gemini-helium");
    expect(withProximity.topOptions[0].isRecommended).toBe(true);
    expect(withProximity.qualityGap?.label).toBe("Index 65 to 55 (-10 points)");
    expect(withProximity.qualityGap?.needsPromptTestWarning).toBe(false);
    expect(withProximity.reason).toContain("within 20 index points");

    // Secondary maximum-savings option (>20 pts weaker) carries the warnings
    expect(withProximity.maxSavingsOption?.modelId).toBe("mistral-5-nano");
    expect(withProximity.maxSavingsOption?.qualityGap?.label).toBe(
      "Index 65 to 33 (-32 points)"
    );
    expect(withProximity.maxSavingsOption?.qualityGap?.needsPromptTestWarning).toBe(
      true
    );
    expect(withProximity.maxSavingsOption?.qualityGap?.warning).toBe(
      "Test on your own prompts before switching."
    );
    expect(withProximity.maxSavingsOption?.isLargeDowngrade).toBe(true);
    expect(withProximity.maxSavingsOption?.largeChangeNotice).toBe(
      "This is a large change. Run a sample of your real prompts through the new model first."
    );

    // Case 2: No eligible model within 20 points -> falls back to cheapest eligible and says so
    const fallbackOnly = optimizeWorkloadLine(
      {
        id: "fallback-switch",
        modelId: "claude-opus-5-6",
        requestsPerMonth: 100_000,
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 500,
        taskType: "chat",
        qualityRequirement: "cheapest",
      },
      {
        allowedModelIds: ["claude-opus-5-6", "mistral-5-nano"],
      }
    );

    expect(fallbackOnly.primaryModelId).toBe("mistral-5-nano");
    expect(fallbackOnly.primaryModelId).toBe(fallbackOnly.topOptions[0].modelId);
    expect(fallbackOnly.reason).toContain("No eligible model scored within 20 index points");
    expect(fallbackOnly.qualityGap?.warning).toBe(
      "Test on your own prompts before switching."
    );
    expect(fallbackOnly.isLargeDowngrade).toBe(true);
    expect(fallbackOnly.maxSavingsOption).toBeUndefined();
  });

  it("rejects out-of-range share inputs", () => {
    expect(() =>
      optimizeWorkloadLine({
        id: "bad-prefix",
        modelId: "claude-haiku-5-5",
        requestsPerMonth: 100,
        inputTokensPerRequest: 500,
        outputTokensPerRequest: 100,
        repeatedPrefixShare: 1.2,
      })
    ).toThrow(/repeatedPrefixShare/);

    expect(() =>
      optimizeWorkloadLine({
        id: "bad-batch",
        modelId: "claude-haiku-5-5",
        requestsPerMonth: 100,
        inputTokensPerRequest: 500,
        outputTokensPerRequest: 100,
        batchableShare: -0.1,
      })
    ).toThrow(/batchableShare/);
  });
});
