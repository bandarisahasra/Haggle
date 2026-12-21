import { describe, expect, it } from "vitest";
import {
  calculateBaselineCost,
  calculateLineBaselineCost,
  resolveTokenRates,
  type WorkloadLine,
} from "./engine";
import { MODEL_PRICING, type ModelId } from "./pricing";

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

    // Input: 1M * $0.10/M = $0.10; Output: 0.01M * $0.50/M = $0.005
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

    // Input: 10.0001M * $0.50/M = $5.00005; Output: 0.1M * $2.50/M = $0.25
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
