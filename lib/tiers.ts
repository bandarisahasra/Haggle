import { ALL_MODEL_IDS, type ModelId } from "./pricing";

/** 1 = frontier/best, 2 = mid/strong general, 3 = small/cheapest. */
export type QualityTier = 1 | 2 | 3;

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
  overallTier: QualityTier;
  byTask: Record<TaskType, QualityTier>;
  /** True until backed by a public benchmark, leaderboard, or provider doc link in MODEL_TIERS.md. */
  provisional: boolean;
  sourceUrl?: string;
  note: string;
}

function uniformTaskTiers(tier: QualityTier): Record<TaskType, QualityTier> {
  return {
    chat: tier,
    classification: tier,
    summarisation: tier,
    code: tier,
    rag: tier,
    agentic: tier,
  };
}

/**
 * Provisional quality tiers mirroring MODEL_TIERS.md.
 *
 * Every row in MODEL_TIERS.md is currently TODO, so all placements below are
 * marked `provisional: true` using the rule: largest model per provider = 1,
 * middle = 2, smallest = 3.
 */
export const MODEL_TIERS: Record<ModelId, ModelTierEntry> = {
  // ---- Anthropic ----
  "claude-opus-5-5": {
    modelId: "claude-opus-5-5",
    overallTier: 1,
    byTask: uniformTaskTiers(1),
    provisional: true,
    note: "Provisional: largest Anthropic model (MODEL_TIERS.md row is TODO).",
  },
  "claude-sonnet-5-5": {
    modelId: "claude-sonnet-5-5",
    overallTier: 2,
    byTask: uniformTaskTiers(2),
    provisional: true,
    note: "Provisional: middle Anthropic model (MODEL_TIERS.md row is TODO).",
  },
  "claude-haiku-5-5": {
    modelId: "claude-haiku-5-5",
    overallTier: 3,
    byTask: uniformTaskTiers(3),
    provisional: true,
    note: "Provisional: smallest Anthropic model (MODEL_TIERS.md row is TODO).",
  },

  // ---- OpenAI ----
  "gpt-6.3-astra": {
    modelId: "gpt-6.3-astra",
    overallTier: 1,
    byTask: uniformTaskTiers(1),
    provisional: true,
    note: "Provisional: largest OpenAI model (MODEL_TIERS.md row is TODO).",
  },
  "gpt-6.2-sol": {
    modelId: "gpt-6.2-sol",
    overallTier: 2,
    byTask: uniformTaskTiers(2),
    provisional: true,
    note: "Provisional: middle OpenAI model (MODEL_TIERS.md row is TODO).",
  },
  "gpt-6-luna": {
    modelId: "gpt-6-luna",
    overallTier: 3,
    byTask: uniformTaskTiers(3),
    provisional: true,
    note: "Provisional: smallest OpenAI model (MODEL_TIERS.md row is TODO).",
  },

  // ---- Google (Gemini) ----
  "gemini-4-carbon": {
    modelId: "gemini-4-carbon",
    overallTier: 1,
    byTask: uniformTaskTiers(1),
    provisional: true,
    note: "Provisional: flagship Gemini model (MODEL_TIERS.md row is TODO).",
  },
  "gemini-neon": {
    modelId: "gemini-neon",
    overallTier: 2,
    byTask: uniformTaskTiers(2),
    provisional: true,
    note: "Provisional candidate: sits between Gemini Carbon and Helium; mid-tier choice vs Helium is unresolved in MODEL_TIERS.md.",
  },
  "gemini-helium": {
    modelId: "gemini-helium",
    overallTier: 2,
    byTask: uniformTaskTiers(2),
    provisional: true,
    note: "Provisional: middle Gemini model listed in MODEL_TIERS.md (judgment call vs Gemini Neon pending).",
  },
  "gemini-3.5-flash-lite": {
    modelId: "gemini-3.5-flash-lite",
    overallTier: 3,
    byTask: uniformTaskTiers(3),
    provisional: true,
    note: "Provisional: smallest Gemini model (MODEL_TIERS.md row is TODO).",
  },

  // ---- Mistral ----
  "mistral-large-4": {
    modelId: "mistral-large-4",
    overallTier: 1,
    byTask: uniformTaskTiers(1),
    provisional: true,
    note: "Provisional: flagship Mistral model (MODEL_TIERS.md row is TODO; note price is currently lower than Medium 3.5).",
  },
  "mistral-medium-3.5": {
    modelId: "mistral-medium-3.5",
    overallTier: 2,
    byTask: uniformTaskTiers(2),
    provisional: true,
    note: "Provisional: middle Mistral model listed in MODEL_TIERS.md (note it currently costs more than Large 4).",
  },
  "mistral-small-4": {
    modelId: "mistral-small-4",
    overallTier: 3,
    byTask: uniformTaskTiers(3),
    provisional: true,
    note: "Provisional candidate: small Mistral tier next size up from Ministral 3 3B (not yet in MODEL_TIERS.md).",
  },
  "ministral-3-3b": {
    modelId: "ministral-3-3b",
    overallTier: 3,
    byTask: uniformTaskTiers(3),
    provisional: true,
    note: "Provisional: smallest Mistral model (MODEL_TIERS.md row is TODO).",
  },

  // ---- DeepSeek (no mid-tier model currently listed) ----
  "deepseek-v4-pro": {
    modelId: "deepseek-v4-pro",
    overallTier: 1,
    byTask: uniformTaskTiers(1),
    provisional: true,
    note: "Provisional: flagship DeepSeek model; DeepSeek lists no mid-tier model (MODEL_TIERS.md row is TODO).",
  },
  "deepseek-flash": {
    modelId: "deepseek-flash",
    overallTier: 3,
    byTask: uniformTaskTiers(3),
    provisional: true,
    note: "Provisional: smallest DeepSeek model; DeepSeek lists no mid-tier model (MODEL_TIERS.md row is TODO).",
  },

  // ---- Hosted open-weight candidates (Groq; final 3 not yet chosen) ----
  "llama-3.3-70b-versatile": {
    modelId: "llama-3.3-70b-versatile",
    overallTier: 1,
    byTask: uniformTaskTiers(1),
    provisional: true,
    note: "Provisional Groq candidate: largest listed Llama option (open-weight trio not yet finalized in MODEL_TIERS.md).",
  },
  "llama-4-scout": {
    modelId: "llama-4-scout",
    overallTier: 2,
    byTask: uniformTaskTiers(2),
    provisional: true,
    note: "Provisional Groq candidate: mid-size listed Llama option (open-weight trio not yet finalized in MODEL_TIERS.md).",
  },
  "llama-3.1-8b-instant": {
    modelId: "llama-3.1-8b-instant",
    overallTier: 3,
    byTask: uniformTaskTiers(3),
    provisional: true,
    note: "Provisional Groq candidate: smallest listed Llama option (open-weight trio not yet finalized in MODEL_TIERS.md).",
  },
  "gpt-oss-120b": {
    modelId: "gpt-oss-120b",
    overallTier: 1,
    byTask: uniformTaskTiers(1),
    provisional: true,
    note: "Provisional Groq candidate: largest listed GPT-OSS option (open-weight trio not yet finalized in MODEL_TIERS.md).",
  },
  "gpt-oss-20b": {
    modelId: "gpt-oss-20b",
    overallTier: 3,
    byTask: uniformTaskTiers(3),
    provisional: true,
    note: "Provisional Groq candidate: smaller listed GPT-OSS option (open-weight trio not yet finalized in MODEL_TIERS.md).",
  },
};

export const PROVISIONAL_TIER_MODEL_IDS: readonly ModelId[] = ALL_MODEL_IDS.filter(
  (id) => MODEL_TIERS[id].provisional
);

export function getModelTier(modelId: ModelId, taskType?: TaskType): QualityTier {
  const entry = MODEL_TIERS[modelId];
  if (!entry) {
    throw new Error(`Unknown model ID for tier lookup: "${String(modelId)}"`);
  }
  return taskType ? entry.byTask[taskType] : entry.overallTier;
}

export function getMaxAllowedTier(requirement: QualityRequirement): QualityTier {
  switch (requirement) {
    case "must_stay_frontier":
      return 1;
    case "good_enough":
      return 2;
    case "cheapest":
      return 3;
  }
}

export function modelMeetsQuality(
  modelId: ModelId,
  requirement: QualityRequirement,
  taskType?: TaskType
): boolean {
  return getModelTier(modelId, taskType) <= getMaxAllowedTier(requirement);
}
