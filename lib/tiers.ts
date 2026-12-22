import { ALL_MODEL_IDS, type ModelId } from "./pricing";

/** 1 = frontier (>=55), 2 = strong general (35-54), 3 = efficient (<35). */
export type RatedQualityTier = 1 | 2 | 3;

/** Tier assigned to a model; "unrated" covers unsourced and not-recommended models. */
export type QualityTier = RatedQualityTier | "unrated";

export type RatingStatus = "rated" | "not_recommended" | "unsourced";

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
  /** Benchmark-based tier (1-3), or "unrated" if unsourced or not recommended. */
  tier: QualityTier;
  status: RatingStatus;
  /** Artificial Analysis Intelligence Index score text from MODEL_TIERS.md, if available. */
  indexScore?: string;
  /** True when the placement is provisional/disputed or not yet sourced. */
  provisional: boolean;
  sourceUrl?: string;
  checkedAt?: string;
  note: string;
}

const TIERS_CHECKED_DATE = "2026-12-22";

/**
 * Minimum allowed tier by task type and quality requirement (from MODEL_TIERS.md).
 * Lower number = higher quality (1 = frontier, 2 = strong, 3 = efficient).
 * A model qualifies as a replacement only when its tier is rated and <= this value.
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
 * Model quality tiers mirroring MODEL_TIERS.md.
 *
 * Models marked "NOT YET SOURCED" or "Not recommended" use tier "unrated" and
 * must never be recommended as replacements (they may still be selected as a
 * user's current model).
 */
export const MODEL_TIERS: Record<ModelId, ModelTierEntry> = {
  // ---- Rated: Tier 1 (Artificial Analysis Intelligence Index >= 55) ----
  "gpt-6.3-astra": {
    modelId: "gpt-6.3-astra",
    tier: 1,
    status: "rated",
    indexScore: "64 (max)",
    provisional: false,
    sourceUrl: "https://journal.qualiteg.com/gpt-6-3-astra-guide/",
    checkedAt: TIERS_CHECKED_DATE,
    note: "Quotes Artificial Analysis Intelligence Index (retrieved 2026-12-14).",
  },
  "gemini-4-carbon": {
    modelId: "gemini-4-carbon",
    tier: 1,
    status: "rated",
    indexScore: "60 (high)",
    provisional: false,
    sourceUrl: "https://theindexofai.com/benchmark/aa-intelligence-index",
    checkedAt: TIERS_CHECKED_DATE,
    note: "Artificial Analysis Intelligence Index snapshot.",
  },
  "claude-opus-5-5": {
    modelId: "claude-opus-5-5",
    tier: 1,
    status: "rated",
    indexScore: "59 (max)",
    provisional: false,
    sourceUrl: "https://journal.qualiteg.com/gpt-6-3-astra-guide/",
    checkedAt: TIERS_CHECKED_DATE,
    note: "Index v5.1 lists it at 55; still tier 1.",
  },
  "gpt-6.2-sol": {
    modelId: "gpt-6.2-sol",
    tier: 1,
    status: "rated",
    indexScore: "57.3 (max)",
    provisional: false,
    sourceUrl:
      "https://www.benchmarkalmanac.com/benchmarks/artificial-analysis-intelligence-index/",
    checkedAt: TIERS_CHECKED_DATE,
    note: "Close to the tier 1 cut-off.",
  },

  // ---- Rated: Tier 2 (Artificial Analysis Intelligence Index 35-54) ----
  "claude-sonnet-5-5": {
    modelId: "claude-sonnet-5-5",
    tier: 2,
    status: "rated",
    indexScore: "54.7 (max)",
    provisional: false,
    sourceUrl: "https://modelcap.ai/benchmarks/aa-intelligence-index",
    checkedAt: TIERS_CHECKED_DATE,
    note: "Just below the tier 1 cut-off. At medium effort it scores about 28 to 30, so results depend on effort setting.",
  },
  "deepseek-flash": {
    modelId: "deepseek-flash",
    tier: 2,
    status: "rated",
    indexScore: "41 (max)",
    provisional: false,
    sourceUrl: "https://theindexofai.com/benchmark/aa-intelligence-index",
    checkedAt: TIERS_CHECKED_DATE,
    note: "Scores above Haiku at far lower price; confirm on the leaderboard.",
  },
  "claude-haiku-5-5": {
    modelId: "claude-haiku-5-5",
    tier: 2,
    status: "rated",
    indexScore: "37 (max)",
    provisional: false,
    sourceUrl: "https://theindexofai.com/benchmark/aa-intelligence-index",
    checkedAt: TIERS_CHECKED_DATE,
    note: "Near the tier 2/3 border.",
  },

  // ---- Rated: Tier 3 (Artificial Analysis Intelligence Index 20-34) ----
  "gpt-6-luna": {
    modelId: "gpt-6-luna",
    tier: 3,
    status: "rated",
    indexScore: "27.9 (max)",
    provisional: false,
    sourceUrl: "https://modelcap.ai/benchmarks/aa-intelligence-index",
    checkedAt: TIERS_CHECKED_DATE,
    note: "Artificial Analysis Intelligence Index snapshot.",
  },
  "mistral-large-4": {
    modelId: "mistral-large-4",
    tier: 3,
    status: "rated",
    indexScore: "26 (high)",
    provisional: false,
    sourceUrl: "https://modelcap.ai/benchmarks/aa-intelligence-index",
    checkedAt: TIERS_CHECKED_DATE,
    note: 'Called a "flagship" by Mistral but scores in tier 3.',
  },
  "deepseek-v4-pro": {
    modelId: "deepseek-v4-pro",
    tier: 3,
    status: "rated",
    indexScore: "23 to 36",
    provisional: true,
    sourceUrl: "https://theindexofai.com/benchmark/aa-intelligence-index",
    checkedAt: TIERS_CHECKED_DATE,
    note: "Provisional: sources disagree (23 vs 36). Check the leaderboard and fix.",
  },

  // ---- Not recommended (score under 20; excluded from recommendations) ----
  "mistral-medium-3.5": {
    modelId: "mistral-medium-3.5",
    tier: "unrated",
    status: "not_recommended",
    indexScore: "about 5",
    provisional: false,
    sourceUrl: "https://modelcap.ai/benchmarks/aa-intelligence-index",
    checkedAt: TIERS_CHECKED_DATE,
    note: "Not recommended: costs $1.50 / $7.50 but scores very low (under 20).",
  },

  // ---- Not yet sourced (excluded from recommendations) ----
  "gemini-helium": {
    modelId: "gemini-helium",
    tier: "unrated",
    status: "unsourced",
    provisional: true,
    note: "NOT YET SOURCED: find it on the Artificial Analysis leaderboard.",
  },
  "gemini-3.5-flash-lite": {
    modelId: "gemini-3.5-flash-lite",
    tier: "unrated",
    status: "unsourced",
    provisional: true,
    note: "NOT YET SOURCED: find it on the Artificial Analysis leaderboard.",
  },
  "ministral-3-3b": {
    modelId: "ministral-3-3b",
    tier: "unrated",
    status: "unsourced",
    provisional: true,
    note: "NOT YET SOURCED: find it on the Artificial Analysis leaderboard.",
  },

  // ---- Candidate models in pricing.ts not yet scored in MODEL_TIERS.md ----
  "gemini-neon": {
    modelId: "gemini-neon",
    tier: "unrated",
    status: "unsourced",
    provisional: true,
    note: "NOT YET SOURCED: candidate model not yet listed in MODEL_TIERS.md.",
  },
  "mistral-small-4": {
    modelId: "mistral-small-4",
    tier: "unrated",
    status: "unsourced",
    provisional: true,
    note: "NOT YET SOURCED: candidate model not yet listed in MODEL_TIERS.md.",
  },
  "llama-3.3-70b-versatile": {
    modelId: "llama-3.3-70b-versatile",
    tier: "unrated",
    status: "unsourced",
    provisional: true,
    note: "NOT YET SOURCED: open-weight candidate not yet chosen in MODEL_TIERS.md.",
  },
  "llama-4-scout": {
    modelId: "llama-4-scout",
    tier: "unrated",
    status: "unsourced",
    provisional: true,
    note: "NOT YET SOURCED: open-weight candidate not yet chosen in MODEL_TIERS.md.",
  },
  "llama-3.1-8b-instant": {
    modelId: "llama-3.1-8b-instant",
    tier: "unrated",
    status: "unsourced",
    provisional: true,
    note: "NOT YET SOURCED: open-weight candidate not yet chosen in MODEL_TIERS.md.",
  },
  "gpt-oss-120b": {
    modelId: "gpt-oss-120b",
    tier: "unrated",
    status: "unsourced",
    provisional: true,
    note: "NOT YET SOURCED: open-weight candidate not yet chosen in MODEL_TIERS.md.",
  },
  "gpt-oss-20b": {
    modelId: "gpt-oss-20b",
    tier: "unrated",
    status: "unsourced",
    provisional: true,
    note: "NOT YET SOURCED: open-weight candidate not yet chosen in MODEL_TIERS.md.",
  },
};

export const PROVISIONAL_TIER_MODEL_IDS: readonly ModelId[] = ALL_MODEL_IDS.filter(
  (id) => MODEL_TIERS[id].provisional
);

export const UNRATED_MODEL_IDS: readonly ModelId[] = ALL_MODEL_IDS.filter(
  (id) => MODEL_TIERS[id].tier === "unrated"
);

export function getModelTier(modelId: ModelId): QualityTier {
  const entry = MODEL_TIERS[modelId];
  if (!entry) {
    throw new Error(`Unknown model ID for tier lookup: "${String(modelId)}"`);
  }
  return entry.tier;
}

export function isRatedModel(modelId: ModelId): boolean {
  return getModelTier(modelId) !== "unrated";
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
  if (tier === "unrated") {
    return false;
  }
  return tier <= getMaxAllowedTier(requirement, taskType);
}
