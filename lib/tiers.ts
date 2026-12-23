import { ALL_MODEL_IDS, type ModelId } from "./pricing";

/** 1 = frontier (>=50), 2 = strong general (30-49), 3 = efficient (20-29). */
export type RatedQualityTier = 1 | 2 | 3;

/**
 * Tier assigned to a model:
 * - 1 | 2 | 3: rated from Artificial Analysis Intelligence Index v5.1
 * - "not_recommended": score below 20 (never suggested as a replacement)
 * - "unrated": no score found (never suggested as a replacement)
 */
export type QualityTier = RatedQualityTier | "not_recommended" | "unrated";

export type TaskType =
  | "chat"
  | "classification"
  | "summarisation"
  | "code"
  | "rag"
  | "agentic";

export type QualityRequirement =
  | "must_stay_frontier"
  | "good_enough"
  | "cheapest";

export interface ModelTierEntry {
  modelId: ModelId;
  tier: QualityTier;
  /** Numeric Artificial Analysis Intelligence Index v5.1 score (best run), when available. */
  indexScore?: number;
  /** Reasoning effort label matching MODEL_TIERS.md (e.g. "high", "xhigh"). */
  scoreNote?: string;
  sourceUrl?: string;
  checkedAt?: string;
  note: string;
}

const TIERS_CHECKED_DATE = "2026-12-22";

export const TIER_BANDS = {
  tier1Min: 50,
  tier2Min: 30,
  tier3Min: 20,
} as const;

export const REASONING_EFFORT_NOTE =
  "Tier recommendations assume each model's highest published reasoning effort on Artificial Analysis Intelligence Index v5.1.";

/**
 * Minimum allowed tier by task type and quality requirement (from MODEL_TIERS.md).
 * Lower number = higher quality (1 = frontier, 2 = strong, 3 = efficient).
 * A model qualifies as a replacement only when its tier is 1, 2, or 3 and <= this value.
 */
export const MINIMUM_TIER_BY_TASK: Record<
  TaskType,
  Record<QualityRequirement, RatedQualityTier>
> = {
  chat: {
    must_stay_frontier: 1,
    good_enough: 2,
    cheapest: 3,
  },
  classification: {
    must_stay_frontier: 1,
    good_enough: 3,
    cheapest: 3,
  },
  summarisation: {
    must_stay_frontier: 1,
    good_enough: 2,
    cheapest: 3,
  },
  code: {
    must_stay_frontier: 1,
    good_enough: 2,
    cheapest: 2,
  },
  rag: {
    must_stay_frontier: 1,
    good_enough: 2,
    cheapest: 3,
  },
  agentic: {
    must_stay_frontier: 1,
    good_enough: 2,
    cheapest: 2,
  },
};

/**
 * Model quality tiers mirroring MODEL_TIERS.md (Artificial Analysis Intelligence Index v5.1).
 *
 * Models marked "not_recommended" (< 20) or "unrated" (no score) remain
 * selectable as the user's current model, but are never recommended as replacements.
 */
export const MODEL_TIERS: Record<ModelId, ModelTierEntry> = {
  // ---- Tier 1 (score >= 50) ----
  "claude-opus-5-6": {
    modelId: "claude-opus-5-6",
    tier: 1,
    indexScore: 65,
    sourceUrl: "https://artificialanalysis.ai/models/claude-opus-5-6",
    checkedAt: TIERS_CHECKED_DATE,
    note: "Newest Opus; same price as 5.5.",
  },
  "gpt-6.3-astra": {
    modelId: "gpt-6.3-astra",
    tier: 1,
    indexScore: 61,
    sourceUrl: "https://artificialanalysis.ai/models/gpt-6-3-astra",
    checkedAt: TIERS_CHECKED_DATE,
    note: "Artificial Analysis Intelligence Index v5.1 best run.",
  },
  "claude-sonnet-5-6": {
    modelId: "claude-sonnet-5-6",
    tier: 1,
    indexScore: 59,
    sourceUrl: "https://artificialanalysis.ai/models/claude-sonnet-5-6",
    checkedAt: TIERS_CHECKED_DATE,
    note: "Newest Sonnet; same price as 5.5.",
  },
  "gemini-4-carbon": {
    modelId: "gemini-4-carbon",
    tier: 1,
    indexScore: 55,
    scoreNote: "high",
    sourceUrl: "https://artificialanalysis.ai/models/gemini-4-carbon",
    checkedAt: TIERS_CHECKED_DATE,
    note: "Artificial Analysis Intelligence Index v5.1 (high effort).",
  },
  "gemini-helium": {
    modelId: "gemini-helium",
    tier: 1,
    indexScore: 55,
    scoreNote: "xhigh",
    sourceUrl: "https://artificialanalysis.ai/models/gemini-helium",
    checkedAt: TIERS_CHECKED_DATE,
    note: "Score drops to 40 at medium effort.",
  },
  "claude-opus-5-5": {
    modelId: "claude-opus-5-5",
    tier: 1,
    indexScore: 55,
    sourceUrl: "https://artificialanalysis.ai/models/claude-opus-5-5",
    checkedAt: TIERS_CHECKED_DATE,
    note: "Artificial Analysis Intelligence Index v5.1 best run.",
  },
  "gpt-6.2-sol": {
    modelId: "gpt-6.2-sol",
    tier: 1,
    indexScore: 54,
    sourceUrl: "https://artificialanalysis.ai/models/gpt-6-2-sol",
    checkedAt: TIERS_CHECKED_DATE,
    note: "Artificial Analysis Intelligence Index v5.1 best run.",
  },
  "claude-sonnet-5-5": {
    modelId: "claude-sonnet-5-5",
    tier: 1,
    indexScore: 52,
    sourceUrl: "https://artificialanalysis.ai/models/claude-sonnet-5-5",
    checkedAt: TIERS_CHECKED_DATE,
    note: "Close to the Tier 1 cut-off; 28 at medium effort.",
  },

  // ---- Tier 2 (score 30-49) ----
  "deepseek-flash": {
    modelId: "deepseek-flash",
    tier: 2,
    indexScore: 38,
    sourceUrl: "https://artificialanalysis.ai/models/deepseek-v4-1-flash",
    checkedAt: TIERS_CHECKED_DATE,
    note: "DeepSeek flash (V4.1 Flash 1214).",
  },
  "mistral-5-flash": {
    modelId: "mistral-5-flash",
    tier: 2,
    indexScore: 37,
    sourceUrl: "https://artificialanalysis.ai/models/mistral-5-0-flash",
    checkedAt: TIERS_CHECKED_DATE,
    note: "Artificial Analysis Intelligence Index v5.1 best run.",
  },
  "claude-haiku-5-5": {
    modelId: "claude-haiku-5-5",
    tier: 2,
    indexScore: 34,
    sourceUrl: "https://artificialanalysis.ai/models/claude-haiku-5-5",
    checkedAt: TIERS_CHECKED_DATE,
    note: "Near the Tier 2/3 border; 22 at medium effort.",
  },
  "mistral-5-nano": {
    modelId: "mistral-5-nano",
    tier: 2,
    indexScore: 33,
    sourceUrl: "https://artificialanalysis.ai/models/mistral-5-0-nano",
    checkedAt: TIERS_CHECKED_DATE,
    note: "Artificial Analysis Intelligence Index v5.1 best run.",
  },

  // ---- Tier 3 (score 20-29) ----
  "gpt-6-luna": {
    modelId: "gpt-6-luna",
    tier: 3,
    indexScore: 24,
    sourceUrl: "https://artificialanalysis.ai/models/gpt-6-luna",
    checkedAt: TIERS_CHECKED_DATE,
    note: "16 at medium effort.",
  },
  "mistral-large-4": {
    modelId: "mistral-large-4",
    tier: 3,
    indexScore: 24,
    sourceUrl: "https://artificialanalysis.ai/models/mistral-large-4",
    checkedAt: TIERS_CHECKED_DATE,
    note: 'Mistral\'s own "flagship" label, but it scores in Tier 3.',
  },

  // ---- Not recommended (score < 20; excluded from recommendations) ----
  "gemini-3.5-flash-lite": {
    modelId: "gemini-3.5-flash-lite",
    tier: "not_recommended",
    indexScore: 12,
    sourceUrl: "https://qquantum.ai/technology/models/gemini/gemini-3-5-flash-lite",
    checkedAt: TIERS_CHECKED_DATE,
    note: "Not recommended (<20). Score from a different aggregator and may use another index version; confirm on artificialanalysis.ai.",
  },

  // ---- Unrated (no score; excluded from recommendations) ----
  "deepseek-v4-pro": {
    modelId: "deepseek-v4-pro",
    tier: "unrated",
    note: "No score found on the current leaderboard list; confirm on artificialanalysis.ai.",
  },
  "gemini-neon": {
    modelId: "gemini-neon",
    tier: "unrated",
    note: "No score found in MODEL_TIERS.md (candidate between Carbon and Helium).",
  },
  "llama-3.3-70b-versatile": {
    modelId: "llama-3.3-70b-versatile",
    tier: "unrated",
    note: "Open-weight model not yet chosen at groq.com/pricing.",
  },
  "llama-4-scout": {
    modelId: "llama-4-scout",
    tier: "unrated",
    note: "Open-weight model not yet chosen at groq.com/pricing.",
  },
  "llama-3.1-8b-instant": {
    modelId: "llama-3.1-8b-instant",
    tier: "unrated",
    note: "Open-weight model not yet chosen at groq.com/pricing.",
  },
  "gpt-oss-120b": {
    modelId: "gpt-oss-120b",
    tier: "unrated",
    note: "Open-weight model not yet chosen at groq.com/pricing.",
  },
  "gpt-oss-20b": {
    modelId: "gpt-oss-20b",
    tier: "unrated",
    note: "Open-weight model not yet chosen at groq.com/pricing.",
  },
};

export const UNRECOMMENDED_MODEL_IDS: readonly ModelId[] = ALL_MODEL_IDS.filter(
  (id) => MODEL_TIERS[id].tier === "unrated" || MODEL_TIERS[id].tier === "not_recommended"
);

export function getModelTier(modelId: ModelId): QualityTier {
  const entry = MODEL_TIERS[modelId];
  if (!entry) {
    throw new Error(`Unknown model ID for tier lookup: "${String(modelId)}"`);
  }
  return entry.tier;
}

export function isRatedModel(modelId: ModelId): boolean {
  const tier = getModelTier(modelId);
  return tier === 1 || tier === 2 || tier === 3;
}

export function getMaxAllowedTier(
  requirement: QualityRequirement,
  taskType: TaskType = "chat"
): RatedQualityTier {
  return MINIMUM_TIER_BY_TASK[taskType][requirement];
}

export function modelMeetsQuality(
  modelId: ModelId,
  requirement: QualityRequirement,
  taskType: TaskType = "chat"
): boolean {
  const tier = getModelTier(modelId);
  if (tier === "unrated" || tier === "not_recommended") {
    return false;
  }
  return tier <= getMaxAllowedTier(requirement, taskType);
}
