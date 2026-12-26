import {
  ALL_MODEL_IDS,
  getModelPricing,
  type ModelId,
  type ModelPricing,
  type ProviderId,
  type TokenRates,
} from "./pricing";
import {
  getMaxAllowedTier,
  getModelTier,
  isRatedModel,
  MODEL_TIERS,
  modelMeetsQuality,
  REASONING_EFFORT_NOTE,
  type QualityRequirement,
  type QualityTier,
  type RatedQualityTier,
  type TaskType,
} from "./tiers";

export const TOKENS_PER_MILLION = 1_000_000;
export const MONTHS_PER_YEAR = 12;
export const COMMITTED_CAPACITY_DISCOUNT = 0.2;
export const DEFAULT_CACHE_HIT_RATE = 0.9;
export const INDEX_DROP_WARNING_THRESHOLD = 15;
export const TOP_OPTIONS_PROXIMITY_THRESHOLD = 20;
export const LARGE_DOWNGRADE_SAVINGS_RATIO = 0.9;
export const INDEX_DROP_WARNING_TEXT = "Test on your own prompts before switching.";
export const LARGE_CHANGE_NOTICE_TEXT =
  "This is a large change. Run a sample of your real prompts through the new model first.";

/**
 * Default fraction of requests considered "easy" enough to route to a Tier 3
 * model per task type. Overridable per workload line via `easyRequestShare`.
 */
export const DEFAULT_ROUTING_EASY_SHARE: Record<TaskType, number> = {
  classification: 0.7,
  summarisation: 0.5,
  rag: 0.4,
  chat: 0.4,
  code: 0.25,
  agentic: 0.15,
};

export type PricingTier = "standard" | "long_context";
export type ModelStrategy = "none" | "downgrade" | "routing";

export interface WorkloadLine {
  id: string;
  label?: string;
  modelId: ModelId;
  requestsPerMonth: number;
  inputTokensPerRequest: number;
  outputTokensPerRequest: number;
}

export interface OptimizationWorkloadLine extends WorkloadLine {
  taskType?: TaskType;
  qualityRequirement?: QualityRequirement;
  /** Fraction (0..1) of input tokens that are a repeated prefix eligible for caching. */
  repeatedPrefixShare?: number;
  /** Fraction (0..1) of requests that can wait up to 24h for batch pricing. */
  batchableShare?: number;
  /** Optional override (0..1) for the fraction of easy requests sent to a small model when routing. */
  easyRequestShare?: number;
}

export interface OptimizeOptions {
  /** Subset of catalog models allowed as downgrade/routing targets. Defaults to all models in MODEL_PRICING. */
  allowedModelIds?: readonly ModelId[];
  /** Assumed cache hit rate (0..1) for providers that charge a cache-write fee. Defaults to 0.9. */
  cacheHitRate?: number;
  /** Flat committed-capacity discount shown separately after list-price levers. Defaults to 0.20. */
  committedDiscountRate?: number;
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

export interface TrafficAllocation {
  modelId: ModelId;
  modelName: string;
  provider: ProviderId;
  qualityTier: QualityTier;
  pricingTier: PricingTier;
  share: number;
  requests: number;
  baseCost: number;
  cachingSaving: number;
  batchSaving: number;
  costAfterListLevers: number;
}

export interface LeverSavings {
  downgrade: number;
  routing: number;
  caching: number;
  batch: number;
  /** Committed-capacity discount shown separately after list-price levers. */
  committedCapacity: number;
}

export interface QualityGapInfo {
  fromModelId: ModelId;
  toModelId: ModelId;
  fromTier: QualityTier;
  toTier: RatedQualityTier;
  fromIndexScore?: number;
  toIndexScore?: number;
  /** toIndexScore - fromIndexScore (negative indicates a quality drop). */
  indexDelta?: number;
  /** Human-readable gap label, e.g. "Index 65 to 33 (-32 points)". */
  label?: string;
  /** True when the index score drops by more than 15 points. */
  needsPromptTestWarning: boolean;
  warning?: string;
}

export interface ModelOption {
  modelId: ModelId;
  modelName: string;
  provider: ProviderId;
  qualityTier: RatedQualityTier;
  indexScore?: number;
  monthlyCost: number;
  savingsVsCurrent: number;
  isCurrent: boolean;
  isRecommended: boolean;
  pricingVerified: boolean;
  withinProximity?: boolean;
  tradeOff: string;
}

export interface MaxSavingsOption {
  modelId: ModelId;
  modelName: string;
  provider: ProviderId;
  qualityTier: RatedQualityTier;
  indexScore?: number;
  monthlyCost: number;
  savingsVsCurrent: number;
  extraSavingsVsPrimary: number;
  qualityGap?: QualityGapInfo;
  isLargeDowngrade: boolean;
  largeChangeNotice?: string;
}

export interface LineOptimizationBreakdown {
  lineId: string;
  label?: string;
  currentModelId: ModelId;
  currentModelName: string;
  currentProvider: ProviderId;
  taskType: TaskType;
  qualityRequirement: QualityRequirement;
  baselineMonthlyCost: number;
  /** Step (a) winner: either downgrade OR routing (never both). */
  modelStrategy: ModelStrategy;
  /** Model chosen for 100% of traffic (downgrade/none) or for hard requests (routing). */
  primaryModelId: ModelId;
  /** Small model chosen for easy requests when modelStrategy === "routing". */
  routedModelId?: ModelId;
  easyRequestShare: number;
  /** Allocation segments after Step (a), with Step (b) and (c) savings applied in order. */
  allocations: TrafficAllocation[];
  savings: LeverSavings;
  /** Monthly cost after (a) model strategy only. */
  costAfterModelStrategy: number;
  /** Monthly cost after (a) + (b) prompt caching. */
  costAfterCaching: number;
  /** Monthly cost after (a) + (b) + (c) batch pricing (excludes committed 20%). */
  optimizedMonthlyCost: number;
  /** Monthly savings from list-price levers (a) + (b) + (c). */
  listPriceMonthlySavings: number;
  /** Monthly cost after (d) flat committed-capacity discount (shown separately). */
  monthlyCostWithCommitted: number;
  /** Total monthly savings including (d) committed-capacity discount. */
  totalMonthlySavingsWithCommitted: number;
  /** Quality gap details for recommended downgrade or routed switch. */
  qualityGap?: QualityGapInfo;
  /** True when downgrade savings exceed 90% of baseline monthly cost. */
  isLargeDowngrade: boolean;
  /** Plain warning shown when downgrade savings exceed 90%. */
  largeChangeNotice?: string;
  /** Top three rated model options meeting the minimum tier (cost-ranked, preferring <=20 index pts). */
  topOptions: ModelOption[];
  /** Cheapest eligible model >20 index points weaker than current, shown separately if cheaper than primary. */
  maxSavingsOption?: MaxSavingsOption;
  /** Explains how topOptions were ranked (e.g. proximity preference). */
  topOptionsRankingNote: string;
  /** Reason summarizing the Step (a) choice. */
  reason: string;
  /** Assumptions and skipped-lever notes for this line. */
  assumptions: string[];
}

export interface OptimizationResult {
  baselineMonthlySpend: number;
  optimizedMonthlySpend: number;
  listPriceMonthlySavings: number;
  annualSavings: number;
  committedCapacityDiscountRate: number;
  committedCapacityMonthlySavings: number;
  monthlySpendWithCommitted: number;
  totalMonthlySavingsWithCommitted: number;
  annualSavingsWithCommitted: number;
  savingsByLever: LeverSavings;
  /** Unique models referenced in this report whose pricing is not fully verified. */
  unverifiedModelsUsed: ModelId[];
  lines: LineOptimizationBreakdown[];
  assumptions: string[];
}

function assertNonNegativeFinite(value: number, fieldName: string, lineId: string): void {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new Error(
      `Invalid ${fieldName} for workload line "${lineId}": expected a finite non-negative number, received ${String(value)}.`
    );
  }
}

function assertUnitInterval(value: number, fieldName: string, lineId: string): void {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(
      `Invalid ${fieldName} for workload line "${lineId}": expected a number between 0 and 1, received ${String(value)}.`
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

function computeSegmentCosts(
  model: ModelPricing,
  requests: number,
  inputTokensPerRequest: number,
  outputTokensPerRequest: number
): { pricingTier: PricingTier; rates: TokenRates; inputCost: number; outputCost: number; totalCost: number } {
  const { tier, rates } = resolveTokenRates(model, inputTokensPerRequest);
  const inputCost = ((requests * inputTokensPerRequest) / TOKENS_PER_MILLION) * rates.inputPerMillion;
  const outputCost = ((requests * outputTokensPerRequest) / TOKENS_PER_MILLION) * rates.outputPerMillion;
  return {
    pricingTier: tier,
    rates,
    inputCost,
    outputCost,
    totalCost: inputCost + outputCost,
  };
}

function compareByCostThenQuality(
  a: { modelId: ModelId; cost: number; tier: RatedQualityTier },
  b: { modelId: ModelId; cost: number; tier: RatedQualityTier },
  currentModelId: ModelId
): number {
  if (Math.abs(a.cost - b.cost) > 1e-12) {
    return a.cost - b.cost;
  }
  if (a.tier !== b.tier) {
    return a.tier - b.tier;
  }
  if (a.modelId === currentModelId && b.modelId !== currentModelId) {
    return -1;
  }
  if (b.modelId === currentModelId && a.modelId !== currentModelId) {
    return 1;
  }
  return a.modelId.localeCompare(b.modelId);
}

function buildQualityGap(
  fromModelId: ModelId,
  toModelId: ModelId
): QualityGapInfo | undefined {
  if (fromModelId === toModelId) return undefined;
  const fromTier = getModelTier(fromModelId);
  const toTierRaw = getModelTier(toModelId);
  if (toTierRaw !== 1 && toTierRaw !== 2 && toTierRaw !== 3) {
    return undefined;
  }

  const fromIndexScore = MODEL_TIERS[fromModelId].indexScore;
  const toIndexScore = MODEL_TIERS[toModelId].indexScore;
  let indexDelta: number | undefined;
  let label: string | undefined;
  let needsPromptTestWarning = false;
  let warning: string | undefined;

  if (fromIndexScore !== undefined && toIndexScore !== undefined) {
    indexDelta = toIndexScore - fromIndexScore;
    const sign = indexDelta > 0 ? "+" : "";
    const unit = Math.abs(indexDelta) === 1 ? "point" : "points";
    label = `Index ${fromIndexScore} to ${toIndexScore} (${sign}${indexDelta} ${unit})`;
    if (fromIndexScore - toIndexScore > INDEX_DROP_WARNING_THRESHOLD) {
      needsPromptTestWarning = true;
      warning = INDEX_DROP_WARNING_TEXT;
    }
  }

  return {
    fromModelId,
    toModelId,
    fromTier,
    toTier: toTierRaw,
    fromIndexScore,
    toIndexScore,
    indexDelta,
    label,
    needsPromptTestWarning,
    warning,
  };
}

function buildOptionTradeOff(params: {
  model: ModelPricing;
  tier: RatedQualityTier;
  currentTier: QualityTier;
  cost: number;
  baseCost: number;
  isCurrent: boolean;
  isRecommended: boolean;
}): string {
  const { model, tier, currentTier, cost, baseCost, isCurrent, isRecommended } = params;
  const parts: string[] = [];

  if (isCurrent) {
    parts.push("Current model (no migration needed)");
  } else if (cost < baseCost - 0.005) {
    const pct = baseCost > 0 ? Math.round(((baseCost - cost) / baseCost) * 100) : 0;
    parts.push(`${pct}% cheaper than current`);
  } else if (cost > baseCost + 0.005) {
    const pct = baseCost > 0 ? Math.round(((cost - baseCost) / baseCost) * 100) : 0;
    parts.push(`${pct}% more expensive than current`);
  } else {
    parts.push("Same list price as current");
  }

  if (currentTier === 1 || currentTier === 2 || currentTier === 3) {
    if (tier > currentTier) {
      parts.push(`steps down from Tier ${currentTier} to Tier ${tier}`);
    } else if (tier < currentTier) {
      parts.push(`upgrades quality from Tier ${currentTier} to Tier ${tier}`);
    } else if (!isCurrent) {
      parts.push(`same Tier ${tier} quality band`);
    }
  } else {
    parts.push(`benchmarked Tier ${tier} (current is unrated/not recommended)`);
  }

  if (isRecommended && !isCurrent) {
    parts.push("lowest-cost eligible choice");
  }
  if (!model.verified) {
    parts.push("some prices still to verify");
  }

  const sentence = parts.join("; ");
  return sentence.charAt(0).toUpperCase() + sentence.slice(1) + ".";
}

/**
 * Optimizes a single workload line in strict sequential order to avoid double-counting:
 *   (a) Model downgrade OR routing easy requests to a small model (whichever saves more).
 *   (b) Prompt caching applied strictly to the model(s) selected in (a).
 *   (c) Batch pricing applied strictly to the post-caching cost of batchable requests.
 *   (d) Flat 20% committed-capacity discount applied at the end and reported separately.
 */
export function optimizeWorkloadLine(
  line: OptimizationWorkloadLine,
  options: OptimizeOptions = {}
): LineOptimizationBreakdown {
  const taskType: TaskType = line.taskType ?? "chat";
  const qualityRequirement: QualityRequirement =
    line.qualityRequirement ?? "must_stay_frontier";
  const repeatedPrefixShare = line.repeatedPrefixShare ?? 0;
  const batchableShare = line.batchableShare ?? 0;
  const cacheHitRate = options.cacheHitRate ?? DEFAULT_CACHE_HIT_RATE;
  const committedDiscountRate =
    options.committedDiscountRate ?? COMMITTED_CAPACITY_DISCOUNT;

  assertUnitInterval(repeatedPrefixShare, "repeatedPrefixShare", line.id);
  assertUnitInterval(batchableShare, "batchableShare", line.id);
  assertUnitInterval(cacheHitRate, "cacheHitRate", "options");
  assertUnitInterval(committedDiscountRate, "committedDiscountRate", "options");

  const easyRequestShare =
    line.easyRequestShare ?? DEFAULT_ROUTING_EASY_SHARE[taskType];
  assertUnitInterval(easyRequestShare, "easyRequestShare", line.id);

  const baseline = calculateLineBaselineCost(line);
  const currentModel = getModelPricing(line.modelId);
  const baseCost = baseline.monthlyCost;
  const allowedIds = options.allowedModelIds ?? ALL_MODEL_IDS;
  const maxAllowedTier = getMaxAllowedTier(qualityRequirement, taskType);

  const assumptions: string[] = [...baseline.assumptions];

  // Ensure current model is validated and resolve unique allowed models.
  const candidateModels: ModelPricing[] = [];
  const seen = new Set<ModelId>();
  for (const id of allowedIds) {
    if (!seen.has(id)) {
      seen.add(id);
      candidateModels.push(getModelPricing(id));
    }
  }

  // ---- Step (a.1): Evaluate full model downgrade ----
  // Rank by cost while preferring models within 20 index points of current,
  // so the primary recommendation always matches the first row of topOptions.
  const currentTier = getModelTier(currentModel.id);
  const currentIndexScore = MODEL_TIERS[currentModel.id].indexScore;

  const downgradeCandidates = candidateModels
    .filter((model) => modelMeetsQuality(model.id, qualityRequirement, taskType))
    .map((model) => {
      const tier = getModelTier(model.id);
      if (!isRatedModel(model.id) || tier === "unrated" || tier === "not_recommended") {
        throw new Error(`Unexpected unrated/not-recommended model passed quality check: "${model.id}"`);
      }
      return {
        model,
        modelId: model.id,
        tier,
        cost: computeSegmentCosts(
          model,
          line.requestsPerMonth,
          line.inputTokensPerRequest,
          line.outputTokensPerRequest
        ).totalCost,
      };
    })
    .sort((a, b) => compareByCostThenQuality(a, b, currentModel.id));

  let rankedCandidates = downgradeCandidates;
  let withinProximity: typeof downgradeCandidates = [];
  let outsideProximity: typeof downgradeCandidates = [];
  let usedProximityFallback = false;
  let topOptionsRankingNote =
    "Ranked by lowest list-price cost among eligible models (current model has no index score).";

  if (currentIndexScore !== undefined) {
    withinProximity = downgradeCandidates.filter((candidate) => {
      const score = MODEL_TIERS[candidate.modelId].indexScore;
      return (
        score !== undefined &&
        Math.abs(score - currentIndexScore) <= TOP_OPTIONS_PROXIMITY_THRESHOLD
      );
    });
    outsideProximity = downgradeCandidates.filter((candidate) => {
      const score = MODEL_TIERS[candidate.modelId].indexScore;
      return (
        score === undefined ||
        Math.abs(score - currentIndexScore) > TOP_OPTIONS_PROXIMITY_THRESHOLD
      );
    });

    const hasAlternativeWithinProximity = withinProximity.some(
      (candidate) => candidate.modelId !== currentModel.id
    );

    if (
      withinProximity.length > 0 &&
      (hasAlternativeWithinProximity || outsideProximity.length === 0)
    ) {
      rankedCandidates = [...withinProximity, ...outsideProximity];
      topOptionsRankingNote = `Ranked by cost, preferring eligible models within ${TOP_OPTIONS_PROXIMITY_THRESHOLD} index points of ${currentModel.displayName} (Index ${currentIndexScore}) to limit quality drop.`;
    } else {
      rankedCandidates = downgradeCandidates;
      usedProximityFallback = downgradeCandidates.length > 0;
      topOptionsRankingNote = `Ranked by cost among eligible models (no other eligible model scored within ${TOP_OPTIONS_PROXIMITY_THRESHOLD} index points of ${currentModel.displayName}).`;
    }
  }

  const bestDowngrade = rankedCandidates[0];
  const downgradeSaving =
    bestDowngrade && bestDowngrade.cost < baseCost
      ? baseCost - bestDowngrade.cost
      : 0;

  // ---- Step (a.2): Evaluate routing easy requests to a rated Tier 3 model ----
  // Do not route away when frontier quality is required, or when the task type
  // never permits Tier 3 (e.g. code, agentic).
  let bestSmallModel:
    | { model: ModelPricing; modelId: ModelId; tier: RatedQualityTier; cost: number }
    | undefined;
  let routingSaving = 0;
  const taskAllowsTier3 = getMaxAllowedTier("cheapest", taskType) === 3;

  if (
    qualityRequirement !== "must_stay_frontier" &&
    taskAllowsTier3 &&
    easyRequestShare > 0
  ) {
    const smallCandidates = candidateModels
      .filter((model) => getModelTier(model.id) === 3)
      .map((model) => ({
        model,
        modelId: model.id,
        tier: 3 as const,
        cost: computeSegmentCosts(
          model,
          line.requestsPerMonth,
          line.inputTokensPerRequest,
          line.outputTokensPerRequest
        ).totalCost,
      }))
      .sort((a, b) => compareByCostThenQuality(a, b, currentModel.id));

    const cheapestSmall = smallCandidates[0];
    if (cheapestSmall && cheapestSmall.cost < baseCost) {
      const hardCost = baseCost * (1 - easyRequestShare);
      const easyCost = cheapestSmall.cost * easyRequestShare;
      const candidateRoutingCost = hardCost + easyCost;
      const candidateSaving = baseCost - candidateRoutingCost;
      if (candidateSaving > 0) {
        bestSmallModel = cheapestSmall;
        routingSaving = candidateSaving;
      }
    }
  }

  // ---- Choose Step (a) winner: downgrade OR routing, whichever saves more ----
  let modelStrategy: ModelStrategy = "none";
  let primaryModelId: ModelId = currentModel.id;
  let routedModelId: ModelId | undefined;
  let chosenDowngradeSaving = 0;
  let chosenRoutingSaving = 0;
  let reason: string;

  interface SegmentPlan {
    model: ModelPricing;
    share: number;
  }
  let segmentPlans: SegmentPlan[];

  if (downgradeSaving === 0 && routingSaving === 0) {
    segmentPlans = [{ model: currentModel, share: 1 }];
    if (
      currentIndexScore !== undefined &&
      withinProximity.length > 0 &&
      outsideProximity.some((c) => c.cost < baseCost)
    ) {
      reason = `Kept ${currentModel.displayName} (lowest-cost eligible option within ${TOP_OPTIONS_PROXIMITY_THRESHOLD} index points; cheaper options with a larger quality drop are shown separately).`;
    } else {
      reason =
        qualityRequirement === "must_stay_frontier"
          ? `Kept ${currentModel.displayName} (no cheaper tier-1 model available for frontier quality).`
          : `Kept ${currentModel.displayName} (already the lowest-cost eligible option at tier ≤ ${maxAllowedTier}).`;
    }
  } else if (routingSaving > downgradeSaving && bestSmallModel) {
    modelStrategy = "routing";
    primaryModelId = currentModel.id;
    routedModelId = bestSmallModel.modelId;
    chosenRoutingSaving = routingSaving;
    segmentPlans = [
      { model: currentModel, share: 1 - easyRequestShare },
      { model: bestSmallModel.model, share: easyRequestShare },
    ];
    reason = `Routed ${Math.round(easyRequestShare * 100)}% of easy ${taskType} requests to ${bestSmallModel.model.displayName} (tier 3) and kept ${Math.round((1 - easyRequestShare) * 100)}% on ${currentModel.displayName}.`;
    assumptions.push(
      `Routing split for ${taskType}: ${Math.round(easyRequestShare * 100)}% easy requests sent to ${bestSmallModel.model.displayName}; beats full downgrade.`
    );
  } else if (bestDowngrade) {
    modelStrategy = "downgrade";
    primaryModelId = bestDowngrade.modelId;
    chosenDowngradeSaving = downgradeSaving;
    segmentPlans = [{ model: bestDowngrade.model, share: 1 }];
    if (usedProximityFallback) {
      reason = `No eligible model scored within ${TOP_OPTIONS_PROXIMITY_THRESHOLD} index points of ${currentModel.displayName}; fell back to the cheapest eligible model, ${bestDowngrade.model.displayName} (tier ${bestDowngrade.tier}).`;
    } else if (currentIndexScore !== undefined) {
      reason = `Switched 100% of traffic from ${currentModel.displayName} to ${bestDowngrade.model.displayName} (lowest-cost eligible model within ${TOP_OPTIONS_PROXIMITY_THRESHOLD} index points, tier ${bestDowngrade.tier}).`;
    } else {
      reason = `Switched 100% of traffic from ${currentModel.displayName} to ${bestDowngrade.model.displayName} (tier ${bestDowngrade.tier}, meets ${qualityRequirement}).`;
    }
    if (routingSaving > 0) {
      assumptions.push(
        `Full downgrade beat routing (not both applied to avoid double-counting).`
      );
    }
  } else {
    segmentPlans = [{ model: currentModel, share: 1 }];
    reason = `Kept ${currentModel.displayName}.`;
  }

  // ---- Step (b) Prompt caching and Step (c) Batch pricing per selected segment ----
  let totalCachingSaving = 0;
  let totalBatchSaving = 0;
  const allocations: TrafficAllocation[] = [];

  for (const plan of segmentPlans) {
    const requests = line.requestsPerMonth * plan.share;
    const seg = computeSegmentCosts(
      plan.model,
      requests,
      line.inputTokensPerRequest,
      line.outputTokensPerRequest
    );

    // Step (b): Prompt caching on the model chosen in (a)
    let cachingSaving = 0;
    if (repeatedPrefixShare > 0 && requests > 0 && line.inputTokensPerRequest > 0) {
      const readRate = plan.model.cache?.readPerMillion;
      if (seg.pricingTier === "long_context") {
        assumptions.push(
          `Prompt caching skipped for ${plan.model.displayName} on >${plan.model.longContext?.thresholdInputTokens.toLocaleString("en-US")} input tokens (long-context cache rates are not published).`
        );
      } else if (readRate === undefined) {
        assumptions.push(
          `Prompt caching skipped for ${plan.model.displayName} (no cache pricing listed in PRICING_SOURCES.md).`
        );
      } else {
        const writeRate = plan.model.cache?.writePerMillion;
        const effectiveHitRate = writeRate !== undefined ? cacheHitRate : 1;
        const effectiveCachedRate =
          writeRate !== undefined
            ? effectiveHitRate * readRate + (1 - effectiveHitRate) * writeRate
            : readRate;

        const cachedPrefixTokens =
          requests * line.inputTokensPerRequest * repeatedPrefixShare;
        const rawCacheSaving =
          (cachedPrefixTokens / TOKENS_PER_MILLION) *
          (seg.rates.inputPerMillion - effectiveCachedRate);
        cachingSaving = Math.max(0, rawCacheSaving);

        if (plan.model.cache?.storagePerMillionPerHour !== undefined) {
          assumptions.push(
            `${plan.model.displayName} cache storage fee ($${plan.model.cache.storagePerMillionPerHour.toFixed(2)}/1M tokens/hr) is excluded because retention duration is not modeled.`
          );
        }
        if (writeRate !== undefined) {
          assumptions.push(
            `Prompt caching on ${plan.model.displayName} assumes ${Math.round(effectiveHitRate * 100)}% read hits / ${Math.round((1 - effectiveHitRate) * 100)}% cache writes.`
          );
        }
      }
    }

    const inputCostAfterCache = seg.inputCost - cachingSaving;
    const costAfterCache = inputCostAfterCache + seg.outputCost;

    // Step (c): Batch pricing applied to post-caching cost (no double-counting with caching)
    let batchSaving = 0;
    if (batchableShare > 0 && requests > 0) {
      const discount = plan.model.batch?.discountFraction;
      if (discount === undefined) {
        assumptions.push(
          `Batch pricing skipped for ${plan.model.displayName} (no batch discount listed in PRICING_SOURCES.md).`
        );
      } else {
        batchSaving = costAfterCache * batchableShare * discount;
      }
    }

    const costAfterListLevers = costAfterCache - batchSaving;
    totalCachingSaving += cachingSaving;
    totalBatchSaving += batchSaving;

    allocations.push({
      modelId: plan.model.id,
      modelName: plan.model.displayName,
      provider: plan.model.provider,
      qualityTier: getModelTier(plan.model.id),
      pricingTier: seg.pricingTier,
      share: plan.share,
      requests,
      baseCost: seg.totalCost,
      cachingSaving,
      batchSaving,
      costAfterListLevers,
    });
  }

  const costAfterModelStrategy = baseCost - chosenDowngradeSaving - chosenRoutingSaving;
  const costAfterCaching = costAfterModelStrategy - totalCachingSaving;
  const optimizedMonthlyCost = costAfterCaching - totalBatchSaving;
  const listPriceMonthlySavings = baseCost - optimizedMonthlyCost;

  // ---- Step (d): Flat 20% committed-capacity discount shown separately ----
  const committedCapacitySaving = optimizedMonthlyCost * committedDiscountRate;
  const monthlyCostWithCommitted = optimizedMonthlyCost - committedCapacitySaving;
  const totalMonthlySavingsWithCommitted = baseCost - monthlyCostWithCommitted;

  // ---- Quality gap & large-change notice (presentation metadata only; price math unchanged) ----
  const targetModelId =
    modelStrategy === "downgrade"
      ? primaryModelId
      : modelStrategy === "routing"
        ? routedModelId
        : undefined;

  const qualityGap = targetModelId
    ? buildQualityGap(currentModel.id, targetModelId)
    : undefined;

  const isLargeDowngrade =
    modelStrategy === "downgrade" &&
    baseCost > 0 &&
    chosenDowngradeSaving / baseCost > LARGE_DOWNGRADE_SAVINGS_RATIO;
  const largeChangeNotice = isLargeDowngrade ? LARGE_CHANGE_NOTICE_TEXT : undefined;

  // ---- Secondary "Maximum savings option (larger quality drop)" ----
  let maxSavingsOption: MaxSavingsOption | undefined;
  if (currentIndexScore !== undefined) {
    const cheaperFarther = outsideProximity
      .filter((candidate) => {
        const score = MODEL_TIERS[candidate.modelId].indexScore;
        return (
          score !== undefined &&
          currentIndexScore - score > TOP_OPTIONS_PROXIMITY_THRESHOLD &&
          candidate.cost < costAfterModelStrategy - 1e-12
        );
      })
      .sort((a, b) => compareByCostThenQuality(a, b, currentModel.id))[0];

    if (cheaperFarther) {
      const farSavings = baseCost - cheaperFarther.cost;
      const farIsLarge =
        baseCost > 0 && farSavings / baseCost > LARGE_DOWNGRADE_SAVINGS_RATIO;
      maxSavingsOption = {
        modelId: cheaperFarther.modelId,
        modelName: cheaperFarther.model.displayName,
        provider: cheaperFarther.model.provider,
        qualityTier: cheaperFarther.tier,
        indexScore: MODEL_TIERS[cheaperFarther.modelId].indexScore,
        monthlyCost: cheaperFarther.cost,
        savingsVsCurrent: farSavings,
        extraSavingsVsPrimary: costAfterModelStrategy - cheaperFarther.cost,
        qualityGap: buildQualityGap(currentModel.id, cheaperFarther.modelId),
        isLargeDowngrade: farIsLarge,
        largeChangeNotice: farIsLarge ? LARGE_CHANGE_NOTICE_TEXT : undefined,
      };
    }
  }

  const topOptions: ModelOption[] = rankedCandidates.slice(0, 3).map((candidate) => {
    const isCurrent = candidate.modelId === currentModel.id;
    const isRecommended =
      (modelStrategy === "downgrade" && candidate.modelId === primaryModelId) ||
      (modelStrategy === "none" && isCurrent) ||
      (modelStrategy === "routing" && candidate.modelId === routedModelId);
    const candidateScore = MODEL_TIERS[candidate.modelId].indexScore;
    const candidateWithinProximity =
      currentIndexScore !== undefined && candidateScore !== undefined
        ? Math.abs(candidateScore - currentIndexScore) <= TOP_OPTIONS_PROXIMITY_THRESHOLD
        : undefined;
    return {
      modelId: candidate.modelId,
      modelName: candidate.model.displayName,
      provider: candidate.model.provider,
      qualityTier: candidate.tier,
      indexScore: candidateScore,
      monthlyCost: candidate.cost,
      savingsVsCurrent: baseCost - candidate.cost,
      isCurrent,
      isRecommended,
      pricingVerified: candidate.model.verified,
      withinProximity: candidateWithinProximity,
      tradeOff: buildOptionTradeOff({
        model: candidate.model,
        tier: candidate.tier,
        currentTier,
        cost: candidate.cost,
        baseCost,
        isCurrent,
        isRecommended,
      }),
    };
  });

  return {
    lineId: line.id,
    label: line.label,
    currentModelId: currentModel.id,
    currentModelName: currentModel.displayName,
    currentProvider: currentModel.provider,
    taskType,
    qualityRequirement,
    baselineMonthlyCost: baseCost,
    modelStrategy,
    primaryModelId,
    routedModelId,
    easyRequestShare: modelStrategy === "routing" ? easyRequestShare : 0,
    allocations,
    savings: {
      downgrade: chosenDowngradeSaving,
      routing: chosenRoutingSaving,
      caching: totalCachingSaving,
      batch: totalBatchSaving,
      committedCapacity: committedCapacitySaving,
    },
    costAfterModelStrategy,
    costAfterCaching,
    optimizedMonthlyCost,
    listPriceMonthlySavings,
    monthlyCostWithCommitted,
    totalMonthlySavingsWithCommitted,
    qualityGap,
    isLargeDowngrade,
    largeChangeNotice,
    topOptions,
    maxSavingsOption,
    topOptionsRankingNote,
    reason,
    assumptions,
  };
}

/**
 * Optimizes all workload lines and returns aggregated spend, lever savings,
 * and a separately reported committed-capacity discount.
 */
export function optimizeWorkload(
  lines: readonly OptimizationWorkloadLine[],
  options: OptimizeOptions = {}
): OptimizationResult {
  const committedDiscountRate =
    options.committedDiscountRate ?? COMMITTED_CAPACITY_DISCOUNT;
  assertUnitInterval(committedDiscountRate, "committedDiscountRate", "options");

  const lineResults = lines.map((line) => optimizeWorkloadLine(line, options));

  const baselineMonthlySpend = lineResults.reduce(
    (sum, line) => sum + line.baselineMonthlyCost,
    0
  );
  const optimizedMonthlySpend = lineResults.reduce(
    (sum, line) => sum + line.optimizedMonthlyCost,
    0
  );
  const savingsByLever: LeverSavings = {
    downgrade: lineResults.reduce((sum, l) => sum + l.savings.downgrade, 0),
    routing: lineResults.reduce((sum, l) => sum + l.savings.routing, 0),
    caching: lineResults.reduce((sum, l) => sum + l.savings.caching, 0),
    batch: lineResults.reduce((sum, l) => sum + l.savings.batch, 0),
    committedCapacity: lineResults.reduce(
      (sum, l) => sum + l.savings.committedCapacity,
      0
    ),
  };

  const listPriceMonthlySavings = baselineMonthlySpend - optimizedMonthlySpend;
  const monthlySpendWithCommitted =
    optimizedMonthlySpend - savingsByLever.committedCapacity;
  const totalMonthlySavingsWithCommitted =
    baselineMonthlySpend - monthlySpendWithCommitted;

  const assumptions: string[] = [
    "Lever order: (a) downgrade OR routing per line (never both), (b) prompt caching on the chosen model(s), (c) batch discount on the post-caching cost, (d) flat committed-capacity discount applied at the end and shown separately.",
    `Committed-capacity discount assumes a flat ${Math.round(committedDiscountRate * 100)}% off optimized list spend (Meterline assumption).`,
    REASONING_EFFORT_NOTE,
  ];

  for (const line of lineResults) {
    for (const note of line.assumptions) {
      assumptions.push(`[${line.lineId}] ${note}`);
    }
  }

  const unverifiedSet = new Set<ModelId>();
  for (const line of lineResults) {
    const idsToCheck: ModelId[] = [
      line.currentModelId,
      line.primaryModelId,
      ...(line.routedModelId ? [line.routedModelId] : []),
      ...line.topOptions.map((opt) => opt.modelId),
    ];
    for (const id of idsToCheck) {
      if (!getModelPricing(id).verified) {
        unverifiedSet.add(id);
      }
    }
  }
  const unverifiedModelsUsed = Array.from(unverifiedSet);

  return {
    baselineMonthlySpend,
    optimizedMonthlySpend,
    listPriceMonthlySavings,
    annualSavings: listPriceMonthlySavings * MONTHS_PER_YEAR,
    committedCapacityDiscountRate: committedDiscountRate,
    committedCapacityMonthlySavings: savingsByLever.committedCapacity,
    monthlySpendWithCommitted,
    totalMonthlySavingsWithCommitted,
    annualSavingsWithCommitted: totalMonthlySavingsWithCommitted * MONTHS_PER_YEAR,
    savingsByLever,
    unverifiedModelsUsed,
    lines: lineResults,
    assumptions,
  };
}
