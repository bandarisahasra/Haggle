import {
  getModelPricing,
  type ModelId,
  type ModelPricing,
  type ProviderId,
  type TokenRates,
} from "./pricing";

export const TOKENS_PER_MILLION = 1_000_000;
export const MONTHS_PER_YEAR = 12;

export type PricingTier = "standard" | "long_context";

export interface WorkloadLine {
  id: string;
  label?: string;
  modelId: ModelId;
  requestsPerMonth: number;
  inputTokensPerRequest: number;
  outputTokensPerRequest: number;
}

export interface ResolvedRates {
  tier: PricingTier;
  rates: TokenRates;
  thresholdInputTokens?: number;
}

export interface LineBaselineBreakdown {
  lineId: string;
  label?: string;
  provider: ProviderId;
  modelId: ModelId;
  modelName: string;
  pricingTier: PricingTier;
  requestsPerMonth: number;
  inputTokensPerRequest: number;
  outputTokensPerRequest: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  appliedRates: TokenRates;
  inputCost: number;
  outputCost: number;
  monthlyCost: number;
  assumptions: string[];
}

export interface BaselineCostResult {
  baselineMonthlySpend: number;
  annualizedBaselineSpend: number;
  lines: LineBaselineBreakdown[];
  assumptions: string[];
}

function assertNonNegativeFinite(value: number, fieldName: string, lineId: string): void {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new Error(
      `Invalid ${fieldName} for workload line "${lineId}": expected a finite non-negative number, received ${String(value)}.`
    );
  }
}

/**
 * Selects the applicable input/output token rates for a single request.
 * Uses the long-context tier when defined and inputTokensPerRequest strictly
 * exceeds the model's threshold.
 */
export function resolveTokenRates(
  model: ModelPricing,
  inputTokensPerRequest: number
): ResolvedRates {
  if (
    model.longContext &&
    inputTokensPerRequest > model.longContext.thresholdInputTokens
  ) {
    return {
      tier: "long_context",
      rates: {
        inputPerMillion: model.longContext.inputPerMillion,
        outputPerMillion: model.longContext.outputPerMillion,
      },
      thresholdInputTokens: model.longContext.thresholdInputTokens,
    };
  }

  return {
    tier: "standard",
    rates: {
      inputPerMillion: model.standard.inputPerMillion,
      outputPerMillion: model.standard.outputPerMillion,
    },
  };
}

/**
 * Calculates the baseline monthly cost for a single workload line using
 * published standard (or long-context) per-token list prices.
 */
export function calculateLineBaselineCost(line: WorkloadLine): LineBaselineBreakdown {
  assertNonNegativeFinite(line.requestsPerMonth, "requestsPerMonth", line.id);
  assertNonNegativeFinite(line.inputTokensPerRequest, "inputTokensPerRequest", line.id);
  assertNonNegativeFinite(line.outputTokensPerRequest, "outputTokensPerRequest", line.id);

  const model = getModelPricing(line.modelId);
  const { tier, rates, thresholdInputTokens } = resolveTokenRates(
    model,
    line.inputTokensPerRequest
  );

  const totalInputTokens = line.requestsPerMonth * line.inputTokensPerRequest;
  const totalOutputTokens = line.requestsPerMonth * line.outputTokensPerRequest;

  const inputCost = (totalInputTokens / TOKENS_PER_MILLION) * rates.inputPerMillion;
  const outputCost = (totalOutputTokens / TOKENS_PER_MILLION) * rates.outputPerMillion;
  const monthlyCost = inputCost + outputCost;

  const assumptions: string[] = [];
  if (tier === "long_context" && thresholdInputTokens !== undefined) {
    assumptions.push(
      `${model.displayName} long-context tier applied because input tokens per request (${line.inputTokensPerRequest.toLocaleString("en-US")}) exceed ${thresholdInputTokens.toLocaleString("en-US")}.`
    );
  }

  return {
    lineId: line.id,
    label: line.label,
    provider: model.provider,
    modelId: model.id,
    modelName: model.displayName,
    pricingTier: tier,
    requestsPerMonth: line.requestsPerMonth,
    inputTokensPerRequest: line.inputTokensPerRequest,
    outputTokensPerRequest: line.outputTokensPerRequest,
    totalInputTokens,
    totalOutputTokens,
    appliedRates: rates,
    inputCost,
    outputCost,
    monthlyCost,
    assumptions,
  };
}

/**
 * Calculates the baseline monthly and annualized spend across all workload lines.
 */
export function calculateBaselineCost(lines: readonly WorkloadLine[]): BaselineCostResult {
  const lineBreakdowns = lines.map(calculateLineBaselineCost);
  const baselineMonthlySpend = lineBreakdowns.reduce(
    (sum, line) => sum + line.monthlyCost,
    0
  );

  const assumptions: string[] = [
    "Baseline uses published list input/output token prices only (no caching, batch, routing, or committed-capacity discounts).",
    "Token counts are treated as exact averages per request; billing assumes USD per 1,000,000 tokens.",
  ];

  for (const line of lineBreakdowns) {
    for (const note of line.assumptions) {
      assumptions.push(`[${line.lineId}] ${note}`);
    }
  }

  return {
    baselineMonthlySpend,
    annualizedBaselineSpend: baselineMonthlySpend * MONTHS_PER_YEAR,
    lines: lineBreakdowns,
    assumptions,
  };
}
