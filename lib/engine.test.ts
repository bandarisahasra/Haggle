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
import { MODEL_TIERS, PROVISIONAL_TIER_MODEL_IDS, getModelTier } from "./tiers";

describe("pricing catalog and provisional tiers integrity", () => {
  it("keeps verified=false for every TO VERIFY price and leaves missing prices undefined", () => {
    // Verified Google models (checked 2026-12-22)
    expect(MODEL_PRICING["gemini-4-carbon"].verified).toBe(true);
    expect(MODEL_PRICING["gemini-helium"].verified).toBe(true);
    expect(MODEL_PRICING["gemini-3.5-flash-lite"].verified).toBe(true);

    // Anthropic standard rates verified, cache & batch TO VERIFY => overall false
    expect(MODEL_PRICING["claude-opus-5-5"].standardVerified).toBe(true);
    expect(MODEL_PRICING["claude-opus-5-5"].cache?.verified).toBe(false);
    expect(MODEL_PRICING["claude-opus-5-5"].batch?.verified).toBe(false);
    expect(MODEL_PRICING["claude-opus-5-5"].verified).toBe(false);

    // OpenAI missing official URL and unverified
    expect(MODEL_PRICING["gpt-6.3-astra"].sourceUrl).toBeUndefined();
    expect(MODEL_PRICING["gpt-6.3-astra"].verified).toBe(false);

    // Missing prices left undefined rather than invented
    expect(MODEL_PRICING["ministral-3-3b"].cache).toBeUndefined();
    expect(MODEL_PRICING["deepseek-v4-pro"].batch).toBeUndefined();
    expect(MODEL_PRICING["deepseek-flash"].batch).toBeUndefined();
    expect(MODEL_PRICING["gemini-4-carbon"].cache?.writePerMillion).toBeUndefined();
    expect(MODEL_PRICING["llama-3.1-8b-instant"].cache).toBeUndefined();
  });

  it("assigns a provisional quality tier (1..3) to every model in MODEL_PRICING", () => {
    for (const modelId of ALL_MODEL_IDS) {
      const entry = MODEL_TIERS[modelId];
      expect(entry).toBeDefined();
      expect([1, 2, 3]).toContain(entry.overallTier);
      expect(entry.provisional).toBe(true);
    }
    expect(PROVISIONAL_TIER_MODEL_IDS.length).toBe(ALL_MODEL_IDS.length);

    // DeepSeek has no mid-tier model
    expect(getModelTier("deepseek-v4-pro")).toBe(1);
    expect(getModelTier("deepseek-flash")).toBe(3);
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

    // Input: 200M * $0.10/M = $20.00; Output: 40M * $0.50/M = $20.00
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

    // Input: 100M * $2.00/M = $200.00; Output: 20M * $10.00/M = $200.00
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

    // Input: 40M * $4.00/M = $160.00; Output: 10M * $20.00/M = $200.00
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

    // Baseline on Opus 5.5:
    //   input: 100M * $4.00 = $400; output: 20M * $20.00 = $400; total = $800
    expect(result.baselineMonthlyCost).toBeCloseTo(800, 10);

    // Step (a): Downgrade 100% to Haiku 5.5 ($20) beats routing (40% easy -> $488)
    //   downgradeSaving = $800 - $20 = $780; routingSaving = $0 (mutually exclusive!)
    expect(result.modelStrategy).toBe("downgrade");
    expect(result.primaryModelId).toBe("claude-haiku-5-5");
    expect(result.savings.downgrade).toBeCloseTo(780, 10);
    expect(result.savings.routing).toBe(0);
    expect(result.costAfterModelStrategy).toBeCloseTo(20, 10);

    // Step (b): Prompt caching on HAIKU 5.5 (NOT Opus 5.5!):
    //   effective cache rate = 0.9 * $0.01 + 0.1 * $0.125 = $0.0215 / M
    //   50M prefix tokens * ($0.10 - $0.0215) = $3.925 (NOT 50M * ($4 - $0.2)!)
    expect(result.savings.caching).toBeCloseTo(3.925, 10);
    expect(result.savings.caching).toBeLessThan(result.costAfterModelStrategy);
    expect(result.costAfterCaching).toBeCloseTo(16.075, 10);

    // Step (c): Batch pricing on POST-CACHING cost ($16.075), NOT pre-cache ($20):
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

  it("picks routing over downgrade when quality must stay tier 2 (good_enough) and easy traffic goes to tier 3", () => {
    const result = optimizeWorkloadLine(
      {
        id: "ticket-classify",
        modelId: "claude-sonnet-5-5",
        requestsPerMonth: 100_000,
        inputTokensPerRequest: 1_000, // 100M in -> $200 on Sonnet, $10 on Haiku
        outputTokensPerRequest: 200, // 20M out -> $200 on Sonnet, $10 on Haiku
        taskType: "classification", // default 70% easy share
        qualityRequirement: "good_enough", // max tier 2 -> Sonnet cannot downgrade to Haiku (tier 3)
      },
      {
        allowedModelIds: ["claude-sonnet-5-5", "claude-haiku-5-5"],
      }
    );

    // Baseline: $400. Downgrade within tier<=2 stays on Sonnet ($0 saving).
    // Routing 70% to Haiku ($20 * 0.7 = $14) + 30% on Sonnet ($400 * 0.3 = $120) = $134
    expect(result.modelStrategy).toBe("routing");
    expect(result.primaryModelId).toBe("claude-sonnet-5-5");
    expect(result.routedModelId).toBe("claude-haiku-5-5");
    expect(result.savings.downgrade).toBe(0);
    expect(result.savings.routing).toBeCloseTo(266, 10);
    expect(result.optimizedMonthlyCost).toBeCloseTo(134, 10);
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
        allowedModelIds: ["claude-opus-5-5", "gemini-4-carbon", "deepseek-v4-pro"],
      }
    );

    expect(result.modelStrategy).toBe("downgrade");
    expect(result.primaryModelId).toBe("deepseek-v4-pro");
    expect(result.savings.downgrade).toBeGreaterThan(0);
    expect(result.savings.routing).toBe(0);
  });

  it("uses implicit caching (no write penalty) for Gemini Carbon and skips caching on Haiku >100K", () => {
    const gemini = optimizeWorkloadLine(
      {
        id: "gemini-rag",
        modelId: "gemini-4-carbon",
        requestsPerMonth: 10_000,
        inputTokensPerRequest: 10_000, // 100M in ($400)
        outputTokensPerRequest: 500, // 5M out ($100)
        qualityRequirement: "must_stay_frontier",
        repeatedPrefixShare: 0.6, // 60M prefix tokens cached at $0.20 vs $4.00
        batchableShare: 0,
      },
      {
        allowedModelIds: ["gemini-4-carbon"],
      }
    );

    // 60M * ($4.00 - $0.20) = $228.00
    expect(gemini.savings.caching).toBeCloseTo(228, 10);
    expect(gemini.optimizedMonthlyCost).toBeCloseTo(272, 10);

    const haikuLong = optimizeWorkloadLine(
      {
        id: "haiku-long-ctx",
        modelId: "claude-haiku-5-5",
        requestsPerMonth: 100,
        inputTokensPerRequest: 120_000, // triggers long_context tier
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
        qualityRequirement: "must_stay_frontier",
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
