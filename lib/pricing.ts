export type ProviderId =
  | "anthropic"
  | "openai"
  | "google"
  | "mistral"
  | "deepseek"
  | "groq";

export type ModelId =
  // Anthropic
  | "claude-opus-5-6"
  | "claude-sonnet-5-6"
  | "claude-opus-5-5"
  | "claude-sonnet-5-5"
  | "claude-haiku-5-5"
  // OpenAI
  | "gpt-6.3-astra"
  | "gpt-6.2-sol"
  | "gpt-6-luna"
  // Google (Gemini)
  | "gemini-4-carbon"
  | "gemini-neon"
  | "gemini-helium"
  | "gemini-3.5-flash-lite"
  // Mistral
  | "mistral-large-4"
  | "mistral-5-flash"
  | "mistral-5-nano"
  // DeepSeek
  | "deepseek-v4-pro"
  | "deepseek-flash"
  // Hosted open-weight candidates (Groq)
  | "llama-3.3-70b-versatile"
  | "llama-4-scout"
  | "llama-3.1-8b-instant"
  | "gpt-oss-120b"
  | "gpt-oss-20b";

export interface TokenRates {
  /** USD per 1,000,000 input tokens. */
  inputPerMillion: number;
  /** USD per 1,000,000 output tokens. */
  outputPerMillion: number;
}

export interface LongContextPricing extends TokenRates {
  /**
   * Long-context rates apply to the entire request when a single request's
   * input token count is strictly greater than this threshold.
   */
  thresholdInputTokens: number;
  /** Whether the long-context rates have been verified on an official page. */
  verified: boolean;
}

export interface CachePricing {
  /** USD per 1,000,000 cached-read input tokens, if published. */
  readPerMillion?: number;
  /** USD per 1,000,000 cache-write input tokens, if published. */
  writePerMillion?: number;
  /** Optional write TTL description (e.g. "5m", "30m", "implicit"). */
  writeTtl?: string;
  /** USD per 1,000,000 cached-read tokens above the long-context threshold, if published. */
  longContextReadPerMillion?: number;
  /** USD per 1,000,000 cache-write tokens above the long-context threshold, if published. */
  longContextWritePerMillion?: number;
  /** USD per 1,000,000 cached tokens per hour of storage, if published. */
  storagePerMillionPerHour?: number;
  /** Whether the cache rates have been verified on an official page. */
  verified: boolean;
}

export interface BatchPricing {
  /** Fractional discount off standard rates (e.g. 0.5 = 50% off). */
  discountFraction: number;
  /** Explicit batch input rate per 1M tokens, if published. */
  inputPerMillion?: number;
  /** Explicit batch output rate per 1M tokens, if published. */
  outputPerMillion?: number;
  /** Explicit batch input rate per 1M tokens above long-context threshold, if published. */
  longContextInputPerMillion?: number;
  /** Explicit batch output rate per 1M tokens above long-context threshold, if published. */
  longContextOutputPerMillion?: number;
  /** Whether the batch discount/rates have been verified on an official page. */
  verified: boolean;
}

export interface ModelPricing {
  id: ModelId;
  provider: ProviderId;
  displayName: string;
  /** Standard rates per 1M tokens. */
  standard: TokenRates;
  /** Whether standard input/output rates have been verified on an official page. */
  standardVerified: boolean;
  /** Optional higher-rate tier for prompts exceeding a token threshold (applies to whole request). */
  longContext?: LongContextPricing;
  /** Prompt caching prices, if listed in PRICING_SOURCES.md. */
  cache?: CachePricing;
  /** Batch API discount/prices, if listed in PRICING_SOURCES.md. */
  batch?: BatchPricing;
  /** Official pricing page URL, when known. */
  sourceUrl?: string;
  /** ISO date (YYYY-MM-DD) when the verified rates were checked. */
  checkedAt?: string;
  /** True only if every price field present on this model is verified. */
  verified: boolean;
  /** True for alternate/candidate models listed as choices in PRICING_SOURCES.md. */
  isCandidate?: boolean;
  /** Notes documenting missing data, ambiguities, or pricing quirks. */
  notes?: string;
}

const ANTHROPIC_PRICING_URL = "https://platform.claude.com/docs/en/about-claude/pricing";
const OPENAI_PRICING_URL = "https://developers.openai.com/api/docs/pricing";
const GOOGLE_PRICING_URL = "https://ai.google.dev/gemini-api/docs/pricing";
const MISTRAL_PRICING_URL = "https://docs.mistral.ai/inference/pricing";
const DEEPSEEK_PRICING_URL = "https://api-docs.deepseek.com/quick_start/pricing";
const GROQ_PRICING_URL = "https://groq.com/pricing";

/**
 * Full pricing catalog mirrored from PRICING_SOURCES.md.
 *
 * Rules:
 * - No invented prices: missing fields are omitted (undefined).
 * - Any price marked TO VERIFY in PRICING_SOURCES.md has verified: false.
 * - Top-level `verified` is true only when every populated price section is verified.
 */
export const MODEL_PRICING: Record<ModelId, ModelPricing> = {
  // ---- Anthropic ----
  "claude-opus-5-6": {
    id: "claude-opus-5-6",
    provider: "anthropic",
    displayName: "Claude Opus 5.6",
    standard: {
      inputPerMillion: 4.0,
      outputPerMillion: 20.0,
    },
    standardVerified: true,
    cache: {
      writePerMillion: 5.0,
      readPerMillion: 0.2,
      writeTtl: "5m",
      verified: true,
    },
    batch: {
      discountFraction: 0.5,
      inputPerMillion: 2.0,
      outputPerMillion: 10.0,
      verified: true,
    },
    sourceUrl: ANTHROPIC_PRICING_URL,
    checkedAt: "2026-12-22",
    verified: true,
    notes: "Current Opus (released 2026-12-21). Batch and caching discounts can be combined.",
  },
  "claude-sonnet-5-6": {
    id: "claude-sonnet-5-6",
    provider: "anthropic",
    displayName: "Claude Sonnet 5.6",
    standard: {
      inputPerMillion: 2.0,
      outputPerMillion: 10.0,
    },
    standardVerified: true,
    cache: {
      writePerMillion: 2.5,
      readPerMillion: 0.1,
      writeTtl: "5m",
      verified: true,
    },
    batch: {
      discountFraction: 0.5,
      inputPerMillion: 1.0,
      outputPerMillion: 5.0,
      verified: true,
    },
    sourceUrl: ANTHROPIC_PRICING_URL,
    checkedAt: "2026-12-22",
    verified: true,
    notes: "Current Sonnet (released 2026-12-21). Batch and caching discounts can be combined.",
  },
  "claude-opus-5-5": {
    id: "claude-opus-5-5",
    provider: "anthropic",
    displayName: "Claude Opus 5.5",
    standard: {
      inputPerMillion: 4.0,
      outputPerMillion: 20.0,
    },
    standardVerified: true,
    cache: {
      writePerMillion: 5.0,
      readPerMillion: 0.2,
      writeTtl: "5m",
      verified: true,
    },
    batch: {
      discountFraction: 0.5,
      inputPerMillion: 2.0,
      outputPerMillion: 10.0,
      verified: true,
    },
    sourceUrl: ANTHROPIC_PRICING_URL,
    checkedAt: "2026-12-22",
    verified: true,
    notes: "Retained for users still running Opus 5.5. Batch and caching discounts can be combined.",
  },
  "claude-sonnet-5-5": {
    id: "claude-sonnet-5-5",
    provider: "anthropic",
    displayName: "Claude Sonnet 5.5",
    standard: {
      inputPerMillion: 2.0,
      outputPerMillion: 10.0,
    },
    standardVerified: true,
    cache: {
      writePerMillion: 2.5,
      readPerMillion: 0.1,
      writeTtl: "5m",
      verified: true,
    },
    batch: {
      discountFraction: 0.5,
      inputPerMillion: 1.0,
      outputPerMillion: 5.0,
      verified: true,
    },
    sourceUrl: ANTHROPIC_PRICING_URL,
    checkedAt: "2026-12-22",
    verified: true,
    notes: "Retained for users still running Sonnet 5.5. Batch and caching discounts can be combined.",
  },
  "claude-haiku-5-5": {
    id: "claude-haiku-5-5",
    provider: "anthropic",
    displayName: "Claude Haiku 5.5",
    standard: {
      inputPerMillion: 0.1,
      outputPerMillion: 0.5,
    },
    standardVerified: true,
    longContext: {
      thresholdInputTokens: 100_000,
      inputPerMillion: 0.5,
      outputPerMillion: 2.5,
      verified: true,
    },
    cache: {
      writePerMillion: 0.125,
      readPerMillion: 0.01,
      longContextWritePerMillion: 0.625,
      longContextReadPerMillion: 0.05,
      writeTtl: "5m",
      verified: true,
    },
    batch: {
      discountFraction: 0.5,
      inputPerMillion: 0.05,
      outputPerMillion: 0.25,
      longContextInputPerMillion: 0.25,
      longContextOutputPerMillion: 1.25,
      verified: true,
    },
    sourceUrl: ANTHROPIC_PRICING_URL,
    checkedAt: "2026-12-22",
    verified: true,
    notes:
      "Current Haiku. Standard, >100K long-context, cache (5m write/read, incl. >100K), and batch (incl. >100K) verified 2026-12-22. Batch and caching combine.",
  },

  // ---- OpenAI ----
  "gpt-6.3-astra": {
    id: "gpt-6.3-astra",
    provider: "openai",
    displayName: "GPT-6.3 Astra",
    standard: {
      inputPerMillion: 8.0,
      outputPerMillion: 40.0,
    },
    standardVerified: true,
    longContext: {
      thresholdInputTokens: 272_000,
      inputPerMillion: 16.0,
      outputPerMillion: 80.0,
      verified: true,
    },
    cache: {
      writePerMillion: 10.0,
      readPerMillion: 0.4,
      writeTtl: "30m",
      verified: true,
    },
    batch: {
      discountFraction: 0.5,
      inputPerMillion: 4.0,
      outputPerMillion: 20.0,
      verified: false,
    },
    sourceUrl: OPENAI_PRICING_URL,
    checkedAt: "2026-12-22",
    verified: false,
    notes:
      "Short-context, 30m cache write/read, and >272K long-context ($16/$80, applies to whole request) verified 2026-12-22. Batch ($4/$20) TO VERIFY.",
  },
  "gpt-6.2-sol": {
    id: "gpt-6.2-sol",
    provider: "openai",
    displayName: "GPT-6.2 Sol",
    standard: {
      inputPerMillion: 2.0,
      outputPerMillion: 10.0,
    },
    standardVerified: true,
    longContext: {
      thresholdInputTokens: 272_000,
      inputPerMillion: 4.0,
      outputPerMillion: 15.0,
      verified: false,
    },
    cache: {
      writePerMillion: 2.5,
      readPerMillion: 0.1,
      writeTtl: "30m",
      verified: true,
    },
    batch: {
      discountFraction: 0.5,
      inputPerMillion: 1.0,
      outputPerMillion: 5.0,
      verified: false,
    },
    sourceUrl: OPENAI_PRICING_URL,
    checkedAt: "2026-12-22",
    verified: false,
    notes:
      "Short-context and 30m cache write/read verified 2026-12-22. >272K long-context (whole request) output rate TO VERIFY (snapshots disagreed: $15 vs $20); batch ($1/$5) TO VERIFY.",
  },
  "gpt-6-luna": {
    id: "gpt-6-luna",
    provider: "openai",
    displayName: "GPT-6 Luna",
    standard: {
      inputPerMillion: 0.1,
      outputPerMillion: 0.5,
    },
    standardVerified: true,
    longContext: {
      thresholdInputTokens: 272_000,
      inputPerMillion: 0.2,
      outputPerMillion: 0.75,
      verified: false,
    },
    cache: {
      writePerMillion: 0.125,
      readPerMillion: 0.01,
      writeTtl: "30m",
      verified: true,
    },
    batch: {
      discountFraction: 0.5,
      inputPerMillion: 0.05,
      outputPerMillion: 0.25,
      verified: false,
    },
    sourceUrl: OPENAI_PRICING_URL,
    checkedAt: "2026-12-22",
    verified: false,
    notes:
      "Short-context and 30m cache write/read verified 2026-12-22. >272K long-context (whole request) output rate TO VERIFY (snapshots disagreed: $0.75 vs $1.00); batch ($0.05/$0.25) TO VERIFY.",
  },

  // ---- Google (Gemini) ----
  "gemini-4-carbon": {
    id: "gemini-4-carbon",
    provider: "google",
    displayName: "Gemini 4 Carbon",
    standard: {
      inputPerMillion: 4.0,
      outputPerMillion: 20.0,
    },
    standardVerified: true,
    cache: {
      readPerMillion: 0.2,
      writeTtl: "implicit",
      verified: true,
    },
    batch: {
      discountFraction: 0.5,
      inputPerMillion: 2.0,
      outputPerMillion: 10.0,
      verified: true,
    },
    sourceUrl: GOOGLE_PRICING_URL,
    checkedAt: "2026-12-22",
    verified: true,
    notes:
      "Implicit caching only (no current cache-write fee; 1.25x write fee starts 2027-01-12 on Gemini 4 models).",
  },
  "gemini-neon": {
    id: "gemini-neon",
    provider: "google",
    displayName: "Gemini Neon",
    standard: {
      inputPerMillion: 3.0,
      outputPerMillion: 15.0,
    },
    standardVerified: true,
    cache: {
      readPerMillion: 0.15,
      verified: true,
    },
    batch: {
      discountFraction: 0.5,
      verified: true,
    },
    sourceUrl: GOOGLE_PRICING_URL,
    checkedAt: "2026-12-22",
    verified: true,
    isCandidate: true,
    notes:
      "Judgment-call alternative between Gemini Carbon and Helium. Explicit batch per-token figures omitted in PRICING_SOURCES.md; 50% Batch API discount applies per page statement.",
  },
  "gemini-helium": {
    id: "gemini-helium",
    provider: "google",
    displayName: "Gemini Helium",
    standard: {
      inputPerMillion: 1.5,
      outputPerMillion: 7.5,
    },
    standardVerified: true,
    cache: {
      readPerMillion: 0.075,
      writeTtl: "implicit",
      verified: true,
    },
    batch: {
      discountFraction: 0.5,
      inputPerMillion: 0.75,
      outputPerMillion: 3.75,
      verified: true,
    },
    sourceUrl: GOOGLE_PRICING_URL,
    checkedAt: "2026-12-22",
    verified: true,
    notes: "Implicit caching only (no current cache-write fee listed).",
  },
  "gemini-3.5-flash-lite": {
    id: "gemini-3.5-flash-lite",
    provider: "google",
    displayName: "Gemini 3.5 Flash-Lite",
    standard: {
      inputPerMillion: 0.3,
      outputPerMillion: 2.5,
    },
    standardVerified: true,
    cache: {
      readPerMillion: 0.03,
      storagePerMillionPerHour: 1.0,
      verified: true,
    },
    batch: {
      discountFraction: 0.5,
      inputPerMillion: 0.15,
      outputPerMillion: 1.25,
      verified: true,
    },
    sourceUrl: GOOGLE_PRICING_URL,
    checkedAt: "2026-12-22",
    verified: true,
    notes:
      "Cache storage is $1.00 per 1M tokens per hour (not included in per-request engine math without TTL duration).",
  },

  // ---- Mistral (only Large 4, 5 Flash, 5 Nano) ----
  "mistral-large-4": {
    id: "mistral-large-4",
    provider: "mistral",
    displayName: "Mistral Large 4",
    standard: {
      inputPerMillion: 0.7,
      outputPerMillion: 2.1,
    },
    standardVerified: true,
    cache: {
      readPerMillion: 0.07,
      verified: true,
    },
    batch: {
      discountFraction: 0.5,
      verified: false,
    },
    sourceUrl: MISTRAL_PRICING_URL,
    checkedAt: "2026-12-22",
    verified: false,
    notes:
      "Standard and cached input verified 2026-12-22 from docs table (FAQ conflicts with $0.50/$1.50). Batch 50% discount from FAQ TO VERIFY on Batch view.",
  },
  "mistral-5-flash": {
    id: "mistral-5-flash",
    provider: "mistral",
    displayName: "Mistral 5 Flash",
    standard: {
      inputPerMillion: 0.21,
      outputPerMillion: 0.6,
    },
    standardVerified: true,
    cache: {
      readPerMillion: 0.025,
      verified: true,
    },
    batch: {
      discountFraction: 0.5,
      verified: false,
    },
    sourceUrl: MISTRAL_PRICING_URL,
    checkedAt: "2026-12-22",
    verified: false,
    notes:
      "Standard and cached input verified 2026-12-22 from docs table. Batch 50% discount from FAQ TO VERIFY on Batch view.",
  },
  "mistral-5-nano": {
    id: "mistral-5-nano",
    provider: "mistral",
    displayName: "Mistral 5 Nano",
    standard: {
      inputPerMillion: 0.105,
      outputPerMillion: 0.3,
    },
    standardVerified: true,
    cache: {
      readPerMillion: 0.0125,
      verified: true,
    },
    batch: {
      discountFraction: 0.5,
      verified: false,
    },
    sourceUrl: MISTRAL_PRICING_URL,
    checkedAt: "2026-12-22",
    verified: false,
    notes:
      "Smallest Mistral model with a benchmark score. Standard and cached input verified 2026-12-22 from docs table. Batch 50% discount from FAQ TO VERIFY on Batch view.",
  },

  // ---- DeepSeek (peak rates used as conservative list price) ----
  "deepseek-v4-pro": {
    id: "deepseek-v4-pro",
    provider: "deepseek",
    displayName: "deepseek-v4-pro",
    standard: {
      inputPerMillion: 1.32,
      outputPerMillion: 3.96,
    },
    standardVerified: true,
    cache: {
      readPerMillion: 0.044,
      verified: true,
    },
    sourceUrl: DEEPSEEK_PRICING_URL,
    checkedAt: "2026-12-22",
    verified: true,
    notes:
      "Verified 2026-12-22; uses peak rates (off-peak is half: $0.022 hit / $0.66 miss / $1.98 out). No separate cache-write fee or batch discount on page.",
  },
  "deepseek-flash": {
    id: "deepseek-flash",
    provider: "deepseek",
    displayName: "deepseek-flash",
    standard: {
      inputPerMillion: 0.3,
      outputPerMillion: 1.2,
    },
    standardVerified: true,
    cache: {
      readPerMillion: 0.006,
      verified: true,
    },
    sourceUrl: DEEPSEEK_PRICING_URL,
    checkedAt: "2026-12-22",
    verified: true,
    notes:
      "Verified 2026-12-22; uses peak rates (off-peak is half: $0.003 hit / $0.15 miss / $0.60 out). No separate cache-write fee or batch discount on page.",
  },

  // ---- Hosted open-weight candidates (Groq) ----
  "llama-3.3-70b-versatile": {
    id: "llama-3.3-70b-versatile",
    provider: "groq",
    displayName: "Llama 3.3 70B Versatile",
    standard: {
      inputPerMillion: 0.59,
      outputPerMillion: 0.79,
    },
    standardVerified: false,
    batch: {
      discountFraction: 0.5,
      verified: false,
    },
    sourceUrl: GROQ_PRICING_URL,
    verified: false,
    isCandidate: true,
    notes: "TO VERIFY; Groq candidate model from third-party sources. Cache prices not listed.",
  },
  "llama-4-scout": {
    id: "llama-4-scout",
    provider: "groq",
    displayName: "Llama 4 Scout",
    standard: {
      inputPerMillion: 0.11,
      outputPerMillion: 0.34,
    },
    standardVerified: false,
    batch: {
      discountFraction: 0.5,
      verified: false,
    },
    sourceUrl: GROQ_PRICING_URL,
    verified: false,
    isCandidate: true,
    notes: "TO VERIFY; Groq candidate model from third-party sources. Cache prices not listed.",
  },
  "llama-3.1-8b-instant": {
    id: "llama-3.1-8b-instant",
    provider: "groq",
    displayName: "Llama 3.1 8B Instant",
    standard: {
      inputPerMillion: 0.05,
      outputPerMillion: 0.08,
    },
    standardVerified: false,
    batch: {
      discountFraction: 0.5,
      verified: false,
    },
    sourceUrl: GROQ_PRICING_URL,
    verified: false,
    isCandidate: true,
    notes: "TO VERIFY; Groq candidate model from third-party sources. Cache prices not listed.",
  },
  "gpt-oss-120b": {
    id: "gpt-oss-120b",
    provider: "groq",
    displayName: "GPT-OSS 120B",
    standard: {
      inputPerMillion: 0.15,
      outputPerMillion: 0.6,
    },
    standardVerified: false,
    batch: {
      discountFraction: 0.5,
      verified: false,
    },
    sourceUrl: GROQ_PRICING_URL,
    verified: false,
    isCandidate: true,
    notes: "TO VERIFY; Groq candidate model from third-party sources. Cache prices not listed.",
  },
  "gpt-oss-20b": {
    id: "gpt-oss-20b",
    provider: "groq",
    displayName: "GPT-OSS 20B",
    standard: {
      inputPerMillion: 0.075,
      outputPerMillion: 0.3,
    },
    standardVerified: false,
    batch: {
      discountFraction: 0.5,
      verified: false,
    },
    sourceUrl: GROQ_PRICING_URL,
    verified: false,
    isCandidate: true,
    notes: "TO VERIFY; Groq candidate model from third-party sources. Cache prices not listed.",
  },
};

export const ALL_MODEL_IDS = Object.keys(MODEL_PRICING) as ModelId[];

export function getModelPricing(modelId: ModelId): ModelPricing {
  const pricing = MODEL_PRICING[modelId];
  if (!pricing) {
    throw new Error(`Unknown model ID: "${String(modelId)}"`);
  }
  return pricing;
}
