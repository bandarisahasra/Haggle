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
  UNRATED_MODEL_IDS,
  getMaxAllowedTier,
  getModelTier,
  isRatedModel,
  modelMeetsQuality,
} from "./tiers";

describe("pricing catalog and MODEL_TIERS.md alignment", () => {
  it("matches verified flags, checkedAt dates, and missing prices from PRICING_SOURCES.md", () => {
    // Anthropic: all verified 2026-12-22
    expect(MODEL_PRICING["claude-opus-5-5"].verified).toBe(true);
    expect(MODEL_PRICING["claude-sonnet-5-5"].verified).toBe(true);
    expect(MODEL_PRICING["claude-haiku-5-5"].verified).toBe(true);
    expect(MODEL_PRICING["claude-haiku-5-5"].cache?.verified).toBe(true);
    expect(MODEL_PRICING["claude-haiku-5-5"].batch?.verified).toBe(true);
    expect(MODEL_PRICING["claude-haiku-5-5"].checkedAt).toBe("2026-12-22");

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

    // Mistral: Medium 3.5 removed, Small 4 is mid-tier (standard verified, batch TO VERIFY)
    expect("mistral-medium-3.5" in MODEL_PRICING).toBe(false);
    expect(MODEL_PRICING["mistral-small-4"].standardVerified).toBe(true);
    expect(MODEL_PRICING["mistral-small-4"].isCandidate).toBeUndefined();
    expect(MODEL_PRICING["mistral-small-4"].cache).toBeUndefined();
    expect(MODEL_PRICING["mistral-small-4"].batch?.verified).toBe(false);
    expect(MODEL_PRICING["mistral-small-4"].verified).toBe(false);
    expect(MODEL_PRICING["mistral-large-4"].standardVerified).toBe(true);
    expect(MODEL_PRICING["mistral-large-4"].cache?.verified).toBe(true);
    expect(MODEL_PRICING["mistral-large-4"].batch?.verified).toBe(false);
    expect(MODEL_PRICING["ministral-3-3b"].cache).toBeUndefined();

    // DeepSeek: verified 2026-12-22, no batch discount on page
    expect(MODEL_PRICING["deepseek-v4-pro"].verified).toBe(true);
    expect(MODEL_PRICING["deepseek-flash"].verified).toBe(true);
    expect(MODEL_PRICING["deepseek-v4-pro"].batch).toBeUndefined();
    expect(MODEL_PRICING["deepseek-flash"].batch).toBeUndefined();

    // Groq candidates still TO VERIFY
    expect(MODEL_PRICING["llama-3.1-8b-instant"].verified).toBe(false);
    expect(MODEL_PRICING["llama-3.1-8b-instant"].cache).toBeUndefined();
  });

  it("matches every model tier and status from MODEL_TIERS.md", () => {
    for (const modelId of ALL_MODEL_IDS) {
      expect(MODEL_TIERS[modelId]).toBeDefined();
    }

    // Tier 1 (>= 55)
    expect(getModelTier("gpt-6.3-astra")).toBe(1);
    expect(getModelTier("gemini-4-carbon")).toBe(1);
    expect(getModelTier("claude-opus-5-5")).toBe(1);
    expect(getModelTier("gpt-6.2-sol")).toBe(1);

    // Tier 2 (35-54)
    expect(getModelTier("claude-sonnet-5-5")).toBe(2);
    expect(getModelTier("deepseek-flash")).toBe(2);
    expect(getModelTier("claude-haiku-5-5")).toBe(2);

    // Tier 3 (20-34)
    expect(getModelTier("gpt-6-luna")).toBe(3);
    expect(getModelTier("mistral-large-4")).toBe(3);
    expect(getModelTier("deepseek-v4-pro")).toBe(3);
    expect(MODEL_TIERS["deepseek-v4-pro"].provisional).toBe(true);
    expect(MODEL_TIERS["claude-opus-5-5"].provisional).toBe(false);

    // Mistral Medium 3.5 removed; Mistral Small 4 is unsourced/unrated
    expect("mistral-medium-3.5" in MODEL_TIERS).toBe(false);
    expect(getModelTier("mistral-small-4")).toBe("unrated");
    expect(MODEL_TIERS["mistral-small-4"].status).toBe("unsourced");
    expect(isRatedModel("mistral-small-4")).toBe(false);

    // Not yet sourced => unrated
    expect(getModelTier("gemini-helium")).toBe("unrated");
    expect(MODEL_TIERS["gemini-helium"].status).toBe("unsourced");
    expect(getModelTier("gemini-3.5-flash-lite")).toBe("unrated");
    expect(getModelTier("ministral-3-3b")).toBe("unrated");
    expect(UNRATED_MODEL_IDS).toContain("mistral-small-4");
    expect(UNRATED_MODEL_IDS).toContain("gemini-helium");
    expect(UNRATED_MODEL_IDS).toContain("llama-3.1-8b-instant");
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

    // Unrated models never meet quality for replacement recommendations
    expect(modelMeetsQuality("mistral-small-4", "cheapest", "classification")).toBe(false);
    expect(modelMeetsQuality("gemini-helium", "cheapest", "chat")).toBe(false);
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
    // Whole request billed at $16 in / $80 out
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
    // Restrict catalog to Claude 5.5 models so hand math is crystal clear.
    const result = optimizeWorkloadLine(
      {
        id: "support-bot",
        modelId: "claude-opus-5-5",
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
          "claude-opus-5-5",
          "claude-sonnet-5-5",
          "claude-haiku-5-5",
        ],
        cacheHitRate: 0.9,
        committedDiscountRate: 0.2,
      }
    );

    // Baseline on Opus 5.5: $400 in + $400 out = $800
    expect(result.baselineMonthlyCost).toBeCloseTo(800, 10);

    // Step (a): Downgrade 100% to Haiku 5.5 (tier 2, $20)
    expect(result.modelStrategy).toBe("downgrade");
    expect(result.primaryModelId).toBe("claude-haiku-5-5");
    expect(result.savings.downgrade).toBeCloseTo(780, 10);
    expect(result.savings.routing).toBe(0);
    expect(result.costAfterModelStrategy).toBeCloseTo(20, 10);

    // Step (b): Prompt caching on HAIKU 5.5 (NOT Opus 5.5!):
    //   effective cache rate = 0.9 * $0.01 + 0.1 * $0.125 = $0.0215 / M
    //   50M prefix tokens * ($0.10 - $0.0215) = $3.925
    expect(result.savings.caching).toBeCloseTo(3.925, 10);
    expect(result.savings.caching).toBeLessThan(result.costAfterModelStrategy);
    expect(result.costAfterCaching).toBeCloseTo(16.075, 10);

    // Step (c): Batch pricing on POST-CACHING cost ($16.075):
    //   $16.075 * 0.4 * 0.5 = $3.215
    expect(result.savings.batch).toBeCloseTo(3.215, 10);
    expect(result.optimizedMonthlyCost).toBeCloseTo(12.86, 10);

    // Step (d): Flat 20% committed discount applied to post-batch cost ($12.86), shown separately:
    expect(result.savings.committedCapacity).toBeCloseTo(2.572, 10);
    expect(result.monthlyCostWithCommitted).toBeCloseTo(10.288, 10);

    // Exact waterfall reconciliation (proves zero double-counting)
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
        modelId: "claude-sonnet-5-5",
        requestsPerMonth: 100_000,
        inputTokensPerRequest: 1_000, // 100M in -> $200 on Sonnet, $10 on GPT-6 Luna
        outputTokensPerRequest: 200, // 20M out -> $200 on Sonnet, $10 on GPT-6 Luna
        taskType: "chat", // default 40% easy share; good_enough allows max tier 2
        qualityRequirement: "good_enough",
      },
      {
        allowedModelIds: ["claude-sonnet-5-5", "gpt-6-luna"],
      }
    );

    // Baseline: $400. Full downgrade stays on Sonnet ($0).
    // Routing 40% to GPT-6 Luna ($20 * 0.4 = $8) + 60% on Sonnet ($400 * 0.6 = $240) = $248
    expect(result.modelStrategy).toBe("routing");
    expect(result.primaryModelId).toBe("claude-sonnet-5-5");
    expect(result.routedModelId).toBe("gpt-6-luna");
    expect(result.savings.downgrade).toBe(0);
    expect(result.savings.routing).toBeCloseTo(152, 10);
    expect(result.optimizedMonthlyCost).toBeCloseTo(248, 10);
  });

  it("never downgrades or routes to tier 3 for code and agentic tasks", () => {
    const codeResult = optimizeWorkloadLine(
      {
        id: "code-gen",
        modelId: "claude-sonnet-5-5",
        requestsPerMonth: 10_000,
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 500,
        taskType: "code",
        qualityRequirement: "cheapest", // still requires tier <= 2 for code
      },
      {
        allowedModelIds: ["claude-sonnet-5-5", "gpt-6-luna", "mistral-large-4"],
      }
    );

    expect(codeResult.modelStrategy).toBe("none");
    expect(codeResult.primaryModelId).toBe("claude-sonnet-5-5");
    expect(codeResult.routedModelId).toBeUndefined();

    const agenticResult = optimizeWorkloadLine(
      {
        id: "agent-loop",
        modelId: "claude-sonnet-5-5",
        requestsPerMonth: 10_000,
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 500,
        taskType: "agentic",
        qualityRequirement: "cheapest", // still requires tier <= 2 for agentic
      },
      {
        allowedModelIds: ["claude-sonnet-5-5", "gpt-6-luna"],
      }
    );

    expect(agenticResult.modelStrategy).toBe("none");
    expect(agenticResult.primaryModelId).toBe("claude-sonnet-5-5");
    expect(agenticResult.routedModelId).toBeUndefined();
  });

  it("allows tier 3 downgrade for classification when quality is good_enough", () => {
    const result = optimizeWorkloadLine(
      {
        id: "classify-good-enough",
        modelId: "claude-sonnet-5-5",
        requestsPerMonth: 10_000,
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 200,
        taskType: "classification",
        qualityRequirement: "good_enough", // min tier 3 per MODEL_TIERS.md
      },
      {
        allowedModelIds: ["claude-sonnet-5-5", "gpt-6-luna"],
      }
    );

    expect(result.modelStrategy).toBe("downgrade");
    expect(result.primaryModelId).toBe("gpt-6-luna");
    expect(result.savings.downgrade).toBeGreaterThan(0);
  });

  it("never recommends unrated (unsourced or not-recommended) models as replacements", () => {
    // Even though Llama 3.1 8B ($0.05/$0.08) and Ministral 3 3B ($0.10/$0.10) are
    // cheaper than Haiku/Sonnet, they are unrated and must be excluded.
    const result = optimizeWorkloadLine(
      {
        id: "exclude-unrated",
        modelId: "claude-opus-5-5",
        requestsPerMonth: 10_000,
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 500,
        taskType: "chat",
        qualityRequirement: "cheapest",
      },
      {
        allowedModelIds: [
          "claude-opus-5-5",
          "claude-sonnet-5-5",
          "llama-3.1-8b-instant",
          "ministral-3-3b",
          "mistral-small-4",
          "gemini-helium",
        ],
      }
    );

    expect(result.modelStrategy).toBe("downgrade");
    expect(result.primaryModelId).toBe("claude-sonnet-5-5");
    expect(result.routedModelId).toBeUndefined();

    // Unrated model can still be used as the *current* model (baseline calculated)
    const currentUnrated = optimizeWorkloadLine(
      {
        id: "current-unrated",
        modelId: "mistral-small-4",
        requestsPerMonth: 10_000,
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 500,
        taskType: "chat",
        qualityRequirement: "good_enough",
      },
      {
        allowedModelIds: ["mistral-small-4", "claude-haiku-5-5"],
      }
    );
    // Mistral Small 4: 10M * $0.15 + 5M * $0.60 = $4.50; Haiku 5.5: $3.50 (cheaper)
    expect(currentUnrated.baselineMonthlyCost).toBeCloseTo(4.5, 10);
    expect(currentUnrated.modelStrategy).toBe("downgrade");
    expect(currentUnrated.primaryModelId).toBe("claude-haiku-5-5");
  });

  it("does not route away when qualityRequirement is must_stay_frontier", () => {
    const result = optimizeWorkloadLine(
      {
        id: "frontier-agent",
        modelId: "claude-opus-5-5",
        requestsPerMonth: 10_000,
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 500,
        taskType: "agentic",
        qualityRequirement: "must_stay_frontier",
      },
      {
        allowedModelIds: ["claude-opus-5-5", "claude-haiku-5-5"],
      }
    );

    expect(result.modelStrategy).toBe("none");
    expect(result.primaryModelId).toBe("claude-opus-5-5");
    expect(result.savings.downgrade).toBe(0);
    expect(result.savings.routing).toBe(0);
  });

  it("switches to a cheaper Tier 1 model when must_stay_frontier allows it", () => {
    const result = optimizeWorkloadLine(
      {
        id: "frontier-code",
        modelId: "claude-opus-5-5",
        requestsPerMonth: 10_000,
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 500,
        taskType: "code",
        qualityRequirement: "must_stay_frontier",
      },
      {
        allowedModelIds: [
          "claude-opus-5-5",
          "gemini-4-carbon",
          "gpt-6.2-sol",
          "deepseek-v4-pro",
        ],
      }
    );

    // deepseek-v4-pro is tier 3 now, so gpt-6.2-sol ($2/$10, tier 1) wins.
    expect(result.modelStrategy).toBe("downgrade");
    expect(result.primaryModelId).toBe("gpt-6.2-sol");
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

  it("skips missing batch discounts (DeepSeek) and missing cache pricing (Ministral) without inventing prices", () => {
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

    const ministral = optimizeWorkloadLine(
      {
        id: "min-cache",
        modelId: "ministral-3-3b",
        requestsPerMonth: 10_000,
        inputTokensPerRequest: 1_000,
        outputTokensPerRequest: 500,
        qualityRequirement: "cheapest",
        repeatedPrefixShare: 0.8,
      },
      {
        allowedModelIds: ["ministral-3-3b"],
      }
    );
    expect(ministral.savings.caching).toBe(0);
    expect(
      ministral.assumptions.some((note) => note.includes("no cache pricing"))
    ).toBe(true);
  });

  it("aggregates multi-line optimization results and separates the 20% committed discount", () => {
    const summary = optimizeWorkload(
      [
        {
          id: "line-1",
          modelId: "claude-opus-5-5",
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
          "claude-opus-5-5",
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
