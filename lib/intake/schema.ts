import { z } from "zod";
import {
  ALL_MODEL_IDS,
  MODEL_PRICING,
  type ModelId,
  type ProviderId,
} from "../pricing";
import type { QualityRequirement, TaskType } from "../tiers";
import {
  MAX_INPUT_TOKENS_PER_REQUEST,
  MAX_LABEL_LENGTH,
  MAX_OUTPUT_TOKENS_PER_REQUEST,
  MAX_REQUESTS_PER_MONTH,
  MAX_WORKLOAD_LINES,
  PROVIDER_IDS,
  PROVIDER_LABELS,
  QUALITY_REQUIREMENTS,
  TASK_TYPES,
} from "../schema";

export const MAX_INTAKE_TEXT_LENGTH = 1_500;
export const MAX_MONTHLY_TOKENS = 1_000_000_000_000;

const MODEL_ID_TUPLE = ALL_MODEL_IDS as [ModelId, ...ModelId[]];

export const intakeRequestSchema = z
  .object({
    text: z
      .string("Describe your workload in plain English.")
      .trim()
      .min(1, "Please enter a short description of your LLM workload.")
      .max(
        MAX_INTAKE_TEXT_LENGTH,
        `Description must be ${MAX_INTAKE_TEXT_LENGTH.toLocaleString("en-US")} characters or fewer.`
      ),
  })
  .strict();

export const intakeInferredFlagsSchema = z
  .object({
    provider: z.boolean(),
    modelId: z.boolean(),
    requestsPerMonth: z.boolean(),
    inputTokensPerRequest: z.boolean(),
    outputTokensPerRequest: z.boolean(),
    taskType: z.boolean(),
    qualityRequirement: z.boolean(),
    repeatedPrefixPercent: z.boolean(),
    batchablePercent: z.boolean(),
  })
  .strict();

const nullablePercentageSchema = (fieldLabel: string) =>
  z
    .number()
    .finite(`${fieldLabel} must be a finite number.`)
    .min(0, `${fieldLabel} must be at least 0%.`)
    .max(100, `${fieldLabel} cannot exceed 100%.`)
    .nullable();

export const intakeWorkloadLineSchema = z
  .object({
    label: z
      .string()
      .max(MAX_LABEL_LENGTH, `Name must be ${MAX_LABEL_LENGTH} characters or fewer.`)
      .nullable(),
    provider: z.enum(PROVIDER_IDS).nullable(),
    modelId: z.enum(MODEL_ID_TUPLE).nullable(),
    originalModelText: z.string().max(120).nullable(),
    requestsPerMonth: z
      .number()
      .finite()
      .int()
      .min(0)
      .max(MAX_REQUESTS_PER_MONTH)
      .nullable(),
    inputTokensPerRequest: z
      .number()
      .finite()
      .int()
      .min(0)
      .max(MAX_INPUT_TOKENS_PER_REQUEST)
      .nullable(),
    outputTokensPerRequest: z
      .number()
      .finite()
      .int()
      .min(0)
      .max(MAX_OUTPUT_TOKENS_PER_REQUEST)
      .nullable(),
    monthlyInputTokens: z
      .number()
      .finite()
      .int()
      .min(0)
      .max(MAX_MONTHLY_TOKENS)
      .nullable(),
    monthlyOutputTokens: z
      .number()
      .finite()
      .int()
      .min(0)
      .max(MAX_MONTHLY_TOKENS)
      .nullable(),
    taskType: z.enum(TASK_TYPES),
    secondaryTasks: z.array(z.string().trim().min(1).max(60)).max(10).nullable(),
    qualityRequirement: z.enum(QUALITY_REQUIREMENTS).nullable(),
    repeatedPrefixPercent: nullablePercentageSchema("Repeated prefix"),
    batchablePercent: nullablePercentageSchema("Batchable share"),
    inferred: intakeInferredFlagsSchema,
    notes: z.string().max(300).nullable(),
  })
  .strict()
  .superRefine((line, ctx) => {
    if (line.modelId !== null) {
      const pricing = MODEL_PRICING[line.modelId];
      if (!pricing) {
        ctx.addIssue({
          code: "custom",
          path: ["modelId"],
          message: "Unsupported modelId.",
        });
        return;
      }
      if (line.provider !== null && pricing.provider !== line.provider) {
        ctx.addIssue({
          code: "custom",
          path: ["modelId"],
          message: `${pricing.displayName} does not belong to ${PROVIDER_LABELS[line.provider]}.`,
        });
      }
    }
  });

export const intakeOutputSchema = z
  .object({
    lines: z.array(intakeWorkloadLineSchema).min(1).max(MAX_WORKLOAD_LINES),
  })
  .strict();

export type IntakeInferredFlags = z.infer<typeof intakeInferredFlagsSchema>;
export type IntakeWorkloadLine = z.infer<typeof intakeWorkloadLineSchema>;
export type IntakeOutput = z.infer<typeof intakeOutputSchema>;

export type ParseIntakeResult =
  | { success: true; data: IntakeOutput }
  | { success: false; error: string };

/**
 * Deterministically maps a free-text model name to a supported provider ID.
 * Returns null if no known pattern matches.
 */
export function inferProvider(modelText: string | null | undefined): ProviderId | null {
  const normalized = modelText?.trim().toLowerCase() ?? "";
  if (!normalized) return null;

  // OpenAI: starts with gpt, o1, o3, o4 (or contains chatgpt)
  if (
    /^(gpt|o1|o3|o4)\b/.test(normalized) ||
    /^(gpt|o1|o3|o4)[0-9-]/.test(normalized) ||
    normalized.includes("chatgpt")
  ) {
    return "openai";
  }
  if (/\b(claude|opus|sonnet|haiku)\b/.test(normalized)) {
    return "anthropic";
  }
  if (/\bgemini\b/.test(normalized)) {
    return "google";
  }
  if (/\b(mistral|ministral|magistral)\b/.test(normalized)) {
    return "mistral";
  }
  if (/\bdeepseek\b/.test(normalized)) {
    return "deepseek";
  }
  if (/\bllama\b/.test(normalized)) {
    return "groq";
  }
  return null;
}

/**
 * Derives a provider ID from a model ID or free-text model name (e.g. "GPT-4o" -> "openai").
 */
export function inferProviderFromModel(
  modelId: ModelId | null,
  originalModelText: string | null
): ProviderId | null {
  const fromText = inferProvider(originalModelText);
  if (fromText) {
    return fromText;
  }
  if (modelId && MODEL_PRICING[modelId]) {
    return MODEL_PRICING[modelId].provider;
  }
  return null;
}

/**
 * Picks a fallback closest supported model for a provider when the AI returned
 * modelId = null for an unsupported model name.
 */
export function getSuggestedModelForProvider(provider: ProviderId): ModelId {
  switch (provider) {
    case "openai":
      return "gpt-6.2-sol";
    case "anthropic":
      return "claude-sonnet-5-6";
    case "google":
      return "gemini-helium";
    case "mistral":
      return "mistral-5-flash";
    case "deepseek":
      return "deepseek-flash";
    case "groq":
      return "llama-3.3-70b-versatile";
  }
}

/**
 * Computes rounded per-request token averages from monthly token totals and a user-supplied request count.
 */
export function computeAveragesFromMonthlyTotals(
  totals: { input: number | null; output: number | null },
  requestsPerMonth: number
): { inputTokensPerRequest: number | null; outputTokensPerRequest: number | null } {
  if (!Number.isFinite(requestsPerMonth) || requestsPerMonth <= 0) {
    return { inputTokensPerRequest: null, outputTokensPerRequest: null };
  }
  return {
    inputTokensPerRequest:
      totals.input !== null ? Math.round(totals.input / requestsPerMonth) : null,
    outputTokensPerRequest:
      totals.output !== null ? Math.round(totals.output / requestsPerMonth) : null,
  };
}

/**
 * Parses raw JSON text from the LLM and validates it strictly against
 * intakeOutputSchema. Rejects invalid JSON, extra fields, bad enums,
 * negative numbers, and out-of-range percentages. Also fills in a missing
 * provider deterministically when the model name/ID is recognisable.
 */
export function parseIntakeOutput(rawText: string): ParseIntakeResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { success: false, error: "Model returned invalid JSON." };
  }

  // Deterministically run inferProvider on originalModelText and apply whenever
  // the AI's provider is missing or disagrees with an obvious match.
  if (
    parsed &&
    typeof parsed === "object" &&
    !Array.isArray(parsed) &&
    Array.isArray((parsed as { lines?: unknown }).lines)
  ) {
    for (const rawLine of (parsed as { lines: unknown[] }).lines) {
      if (rawLine && typeof rawLine === "object" && !Array.isArray(rawLine)) {
        const line = rawLine as Record<string, unknown>;
        const orig =
          typeof line.originalModelText === "string" ? line.originalModelText : null;
        const modelId =
          typeof line.modelId === "string" && line.modelId in MODEL_PRICING
            ? (line.modelId as ModelId)
            : null;
        const obviousFromText = inferProvider(orig);
        const derived = obviousFromText ?? inferProviderFromModel(modelId, orig);

        if (obviousFromText && line.provider !== obviousFromText) {
          line.provider = obviousFromText;
          if (line.inferred && typeof line.inferred === "object") {
            (line.inferred as Record<string, unknown>).provider = true;
          }
          if (modelId && MODEL_PRICING[modelId].provider !== obviousFromText) {
            line.modelId = null;
          }
        } else if ((line.provider === null || line.provider === "") && derived) {
          line.provider = derived;
          if (line.inferred && typeof line.inferred === "object") {
            (line.inferred as Record<string, unknown>).provider = true;
          }
        }
      }
    }
  }

  const validated = intakeOutputSchema.safeParse(parsed);
  if (!validated.success) {
    const first = validated.error.issues[0];
    const path = first?.path.join(".") || "root";
    return {
      success: false,
      error: `Model output failed schema validation at ${path}: ${first?.message ?? "invalid structure"}`,
    };
  }

  return { success: true, data: validated.data };
}

/**
 * JSON Schema passed to Gemini's structured output (`responseSchema`).
 * Even with Gemini JSON mode enabled, responses are still validated with Zod.
 */
export const INTAKE_GEMINI_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    lines: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          label: { type: "STRING", nullable: true },
          provider: {
            type: "STRING",
            enum: [...PROVIDER_IDS],
            nullable: true,
          },
          modelId: {
            type: "STRING",
            enum: [...ALL_MODEL_IDS],
            nullable: true,
          },
          originalModelText: { type: "STRING", nullable: true },
          requestsPerMonth: { type: "INTEGER", nullable: true },
          inputTokensPerRequest: { type: "INTEGER", nullable: true },
          outputTokensPerRequest: { type: "INTEGER", nullable: true },
          monthlyInputTokens: { type: "INTEGER", nullable: true },
          monthlyOutputTokens: { type: "INTEGER", nullable: true },
          taskType: {
            type: "STRING",
            enum: [...TASK_TYPES],
          },
          secondaryTasks: {
            type: "ARRAY",
            items: { type: "STRING" },
            nullable: true,
          },
          qualityRequirement: {
            type: "STRING",
            enum: [...QUALITY_REQUIREMENTS],
            nullable: true,
          },
          repeatedPrefixPercent: { type: "NUMBER", nullable: true },
          batchablePercent: { type: "NUMBER", nullable: true },
          inferred: {
            type: "OBJECT",
            properties: {
              provider: { type: "BOOLEAN" },
              modelId: { type: "BOOLEAN" },
              requestsPerMonth: { type: "BOOLEAN" },
              inputTokensPerRequest: { type: "BOOLEAN" },
              outputTokensPerRequest: { type: "BOOLEAN" },
              taskType: { type: "BOOLEAN" },
              qualityRequirement: { type: "BOOLEAN" },
              repeatedPrefixPercent: { type: "BOOLEAN" },
              batchablePercent: { type: "BOOLEAN" },
            },
            required: [
              "provider",
              "modelId",
              "requestsPerMonth",
              "inputTokensPerRequest",
              "outputTokensPerRequest",
              "taskType",
              "qualityRequirement",
              "repeatedPrefixPercent",
              "batchablePercent",
            ],
          },
          notes: { type: "STRING", nullable: true },
        },
        required: [
          "label",
          "provider",
          "modelId",
          "originalModelText",
          "requestsPerMonth",
          "inputTokensPerRequest",
          "outputTokensPerRequest",
          "monthlyInputTokens",
          "monthlyOutputTokens",
          "taskType",
          "secondaryTasks",
          "qualityRequirement",
          "repeatedPrefixPercent",
          "batchablePercent",
          "inferred",
          "notes",
        ],
      },
    },
  },
  required: ["lines"],
} as const;

export type InferredFieldKey = keyof IntakeInferredFlags;

export interface WorkloadDraft {
  id: string;
  label: string;
  provider: ProviderId | "";
  modelId: ModelId | "";
  requestsPerMonth: string;
  inputTokensPerRequest: string;
  outputTokensPerRequest: string;
  taskType: TaskType | "";
  qualityRequirement: QualityRequirement | "";
  repeatedPrefixPercent: string;
  batchablePercent: string;
}

export type FieldOrigin = "inferred" | "calculated" | "assumed_zero";
export type FieldOrigins = Partial<Record<InferredFieldKey, FieldOrigin>>;

export interface MonthlyTokenTotals {
  input: number | null;
  output: number | null;
}

/**
 * Converts a validated intake line into form draft state, preserving any
 * deterministically inferred provider even when the exact model is unsupported.
 */
export function intakeLineToDraft(
  line: IntakeWorkloadLine,
  id: string
): {
  draft: WorkloadDraft;
  origins: FieldOrigins;
  note: string | null;
  secondaryTasks: string[];
  originalModelText: string | null;
  suggestedModelId: ModelId | null;
  monthlyTotals: MonthlyTokenTotals | null;
} {
  const needsModelConfirmation = line.modelId === null || line.inferred.modelId;
  const derivedProvider = inferProvider(line.originalModelText);
  const provider: ProviderId | "" =
    derivedProvider ??
    line.provider ??
    (line.modelId && MODEL_PRICING[line.modelId]
      ? MODEL_PRICING[line.modelId].provider
      : "");
  const confirmedModelId: ModelId | "" =
    !needsModelConfirmation &&
    line.modelId !== null &&
    provider !== "" &&
    MODEL_PRICING[line.modelId]?.provider === provider
      ? line.modelId
      : "";
  const suggestedModelId: ModelId | null = needsModelConfirmation
    ? line.modelId &&
      provider !== "" &&
      MODEL_PRICING[line.modelId]?.provider === provider
      ? line.modelId
      : provider !== ""
        ? getSuggestedModelForProvider(provider)
        : null
    : null;

  const origins: FieldOrigins = {};
  if ((line.inferred.provider || derivedProvider !== null) && provider !== "") {
    origins.provider = "inferred";
  }
  if (line.inferred.modelId || suggestedModelId !== null) {
    origins.modelId = "inferred";
  }
  if (line.inferred.requestsPerMonth && line.requestsPerMonth !== null) {
    origins.requestsPerMonth = "inferred";
  }
  if (line.inferred.inputTokensPerRequest && line.inputTokensPerRequest !== null) {
    origins.inputTokensPerRequest = "inferred";
  }
  if (line.inferred.outputTokensPerRequest && line.outputTokensPerRequest !== null) {
    origins.outputTokensPerRequest = "inferred";
  }
  if (line.inferred.taskType && line.taskType !== null) {
    origins.taskType = "inferred";
  }
  if (line.inferred.qualityRequirement && line.qualityRequirement !== null) {
    origins.qualityRequirement = "inferred";
  }
  if (line.inferred.repeatedPrefixPercent && line.repeatedPrefixPercent !== null) {
    origins.repeatedPrefixPercent = "inferred";
  } else if (line.repeatedPrefixPercent === null) {
    origins.repeatedPrefixPercent = "assumed_zero";
  }
  if (line.inferred.batchablePercent && line.batchablePercent !== null) {
    origins.batchablePercent = "inferred";
  } else if (line.batchablePercent === null) {
    origins.batchablePercent = "assumed_zero";
  }

  const hasMonthlyTotals =
    line.monthlyInputTokens !== null || line.monthlyOutputTokens !== null;

  return {
    draft: {
      id,
      label: line.label ?? "",
      provider,
      modelId: confirmedModelId,
      requestsPerMonth:
        line.requestsPerMonth !== null ? String(line.requestsPerMonth) : "",
      inputTokensPerRequest:
        line.inputTokensPerRequest !== null ? String(line.inputTokensPerRequest) : "",
      outputTokensPerRequest:
        line.outputTokensPerRequest !== null ? String(line.outputTokensPerRequest) : "",
      taskType: line.taskType ?? "",
      qualityRequirement: line.qualityRequirement ?? "",
      repeatedPrefixPercent:
        line.repeatedPrefixPercent !== null ? String(line.repeatedPrefixPercent) : "0",
      batchablePercent:
        line.batchablePercent !== null ? String(line.batchablePercent) : "0",
    },
    origins,
    note: line.notes,
    secondaryTasks: line.secondaryTasks ?? [],
    originalModelText: line.originalModelText,
    suggestedModelId,
    monthlyTotals: hasMonthlyTotals
      ? { input: line.monthlyInputTokens, output: line.monthlyOutputTokens }
      : null,
  };
}

export function getProviderDisplayCatalog(): Record<ProviderId, ModelId[]> {
  const byProvider: Record<ProviderId, ModelId[]> = {
    anthropic: [],
    openai: [],
    google: [],
    mistral: [],
    deepseek: [],
    groq: [],
  };
  for (const id of ALL_MODEL_IDS) {
    byProvider[MODEL_PRICING[id].provider].push(id);
  }
  return byProvider;
}
