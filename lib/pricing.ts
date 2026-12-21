export type ProviderId = "anthropic";

export type ModelId =
  | "claude-haiku-5-5"
  | "claude-sonnet-5-5"
  | "claude-opus-5-5";

export interface TokenRates {
  /** USD per 1,000,000 input tokens. */
  inputPerMillion: number;
  /** USD per 1,000,000 output tokens. */
  outputPerMillion: number;
}

export interface LongContextPricing extends TokenRates {
  /**
   * Long-context rates apply when a single request's input token count
   * is strictly greater than this threshold.
   */
  thresholdInputTokens: number;
}

export interface ModelPricing {
  id: ModelId;
  provider: ProviderId;
  displayName: string;
  /** Standard rates per 1M tokens. */
  standard: TokenRates;
  /** Optional higher-rate tier for prompts exceeding a token threshold. */
  longContext?: LongContextPricing;
  /** Official pricing page where these rates were verified. */
  sourceUrl: string;
  /** ISO date (YYYY-MM-DD) when these rates were verified. */
  checkedAt: string;
}

const ANTHROPIC_PRICING_URL = "https://platform.claude.com/docs/en/about-claude/pricing";
const VERIFIED_DATE = "2026-12-21";

/**
 * Verified Stage 1 pricing catalog.
 *
 * Scope: Anthropic Claude 5.5 models only (baseline input/output rates).
 * Prompt caching, batch pricing, and other providers are intentionally
 * omitted until verified and added in Stage 2.
 */
export const MODEL_PRICING: Record<ModelId, ModelPricing> = {
  "claude-haiku-5-5": {
    id: "claude-haiku-5-5",
    provider: "anthropic",
    displayName: "Claude Haiku 5.5",
    standard: {
      inputPerMillion: 0.1,
      outputPerMillion: 0.5,
    },
    longContext: {
      thresholdInputTokens: 100_000,
      inputPerMillion: 0.5,
      outputPerMillion: 2.5,
    },
    sourceUrl: ANTHROPIC_PRICING_URL,
    checkedAt: VERIFIED_DATE,
  },
  "claude-sonnet-5-5": {
    id: "claude-sonnet-5-5",
    provider: "anthropic",
    displayName: "Claude Sonnet 5.5",
    standard: {
      inputPerMillion: 2.0,
      outputPerMillion: 10.0,
    },
    sourceUrl: ANTHROPIC_PRICING_URL,
    checkedAt: VERIFIED_DATE,
  },
  "claude-opus-5-5": {
    id: "claude-opus-5-5",
    provider: "anthropic",
    displayName: "Claude Opus 5.5",
    standard: {
      inputPerMillion: 4.0,
      outputPerMillion: 20.0,
    },
    sourceUrl: ANTHROPIC_PRICING_URL,
    checkedAt: VERIFIED_DATE,
  },
};

export function getModelPricing(modelId: ModelId): ModelPricing {
  const pricing = MODEL_PRICING[modelId];
  if (!pricing) {
    throw new Error(`Unknown model ID: "${String(modelId)}"`);
  }
  return pricing;
}
