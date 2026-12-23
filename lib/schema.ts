import { z } from "zod";
import {
  ALL_MODEL_IDS,
  MODEL_PRICING,
  type ModelId,
  type ProviderId,
} from "./pricing";
import type { OptimizationWorkloadLine } from "./engine";
import type { QualityRequirement, TaskType } from "./tiers";

export const MAX_WORKLOAD_LINES = 20;
export const MAX_LABEL_LENGTH = 80;
export const MAX_REQUESTS_PER_MONTH = 1_000_000_000;
export const MAX_INPUT_TOKENS_PER_REQUEST = 2_000_000;
export const MAX_OUTPUT_TOKENS_PER_REQUEST = 500_000;

export const PROVIDER_IDS = [
  "anthropic",
  "openai",
  "google",
  "mistral",
  "deepseek",
  "groq",
] as const satisfies readonly ProviderId[];

export const PROVIDER_LABELS: Record<ProviderId, string> = {
  anthropic: "Anthropic",
  openai: "OpenAI",
  google: "Google (Gemini)",
  mistral: "Mistral",
  deepseek: "DeepSeek",
  groq: "Groq (open-weight)",
};

export const TASK_TYPES = [
  "chat",
  "classification",
  "summarisation",
  "code",
  "rag",
  "agentic",
] as const satisfies readonly TaskType[];

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  chat: "Chat",
  classification: "Classification / extraction",
  summarisation: "Summarisation",
  code: "Code generation",
  rag: "RAG / Q&A",
  agentic: "Agentic / multi-step",
};

export const QUALITY_REQUIREMENTS = [
  "must_stay_frontier",
  "good_enough",
  "cheapest",
] as const satisfies readonly QualityRequirement[];

export const QUALITY_REQUIREMENT_LABELS: Record<QualityRequirement, string> = {
  must_stay_frontier: "Must stay frontier",
  good_enough: "Good enough is fine",
  cheapest: "Cheapest that works",
};

const MODEL_ID_TUPLE = ALL_MODEL_IDS as [ModelId, ...ModelId[]];

/** Returns all catalog models belonging to the given provider. */
export function getModelsForProvider(provider: ProviderId) {
  return ALL_MODEL_IDS.map((id) => MODEL_PRICING[id]).filter(
    (model) => model.provider === provider
  );
}

/** Returns the first model ID listed for the given provider. */
export function getDefaultModelForProvider(provider: ProviderId): ModelId {
  const models = getModelsForProvider(provider);
  if (models.length === 0) {
    throw new Error(`No models configured for provider "${provider}".`);
  }
  return models[0].id;
}

const percentageSchema = (fieldLabel: string) =>
  z
    .number("Enter a valid percentage.")
    .finite(`${fieldLabel} must be a finite number.`)
    .min(0, `${fieldLabel} must be at least 0%.`)
    .max(100, `${fieldLabel} cannot exceed 100%.`);

export const workloadLineSchema = z
  .object({
    id: z.string().min(1, "Line ID is required."),
    label: z
      .string()
      .max(MAX_LABEL_LENGTH, `Name must be ${MAX_LABEL_LENGTH} characters or fewer.`)
      .optional(),
    provider: z.enum(PROVIDER_IDS, "Choose a provider."),
    modelId: z.enum(MODEL_ID_TUPLE, "Choose a model."),
    requestsPerMonth: z
      .number("Enter requests per month.")
      .finite("Requests per month must be a finite number.")
      .int("Requests per month must be a whole number.")
      .min(0, "Requests per month cannot be negative.")
      .max(
        MAX_REQUESTS_PER_MONTH,
        `Requests per month cannot exceed ${MAX_REQUESTS_PER_MONTH.toLocaleString("en-US")}.`
      ),
    inputTokensPerRequest: z
      .number("Enter average input tokens.")
      .finite("Input tokens must be a finite number.")
      .int("Input tokens must be a whole number.")
      .min(0, "Input tokens cannot be negative.")
      .max(
        MAX_INPUT_TOKENS_PER_REQUEST,
        `Input tokens cannot exceed ${MAX_INPUT_TOKENS_PER_REQUEST.toLocaleString("en-US")}.`
      ),
    outputTokensPerRequest: z
      .number("Enter average output tokens.")
      .finite("Output tokens must be a finite number.")
      .int("Output tokens must be a whole number.")
      .min(0, "Output tokens cannot be negative.")
      .max(
        MAX_OUTPUT_TOKENS_PER_REQUEST,
        `Output tokens cannot exceed ${MAX_OUTPUT_TOKENS_PER_REQUEST.toLocaleString("en-US")}.`
      ),
    taskType: z.enum(TASK_TYPES, "Choose a task type."),
    qualityRequirement: z.enum(
      QUALITY_REQUIREMENTS,
      "Choose a quality requirement."
    ),
    repeatedPrefixPercent: percentageSchema("Repeated prefix"),
    batchablePercent: percentageSchema("Batchable share"),
  })
  .superRefine((line, ctx) => {
    const pricing = MODEL_PRICING[line.modelId];
    if (!pricing) {
      ctx.addIssue({
        code: "custom",
        path: ["modelId"],
        message: "Selected model is not in the catalog.",
      });
      return;
    }
    if (pricing.provider !== line.provider) {
      ctx.addIssue({
        code: "custom",
        path: ["modelId"],
        message: `${pricing.displayName} does not belong to ${PROVIDER_LABELS[line.provider]}.`,
      });
    }
  });

export const workloadFormSchema = z.object({
  lines: z
    .array(workloadLineSchema)
    .min(1, "Add at least one workload line.")
    .max(MAX_WORKLOAD_LINES, `You can add up to ${MAX_WORKLOAD_LINES} workload lines.`),
});

export type WorkloadLine = z.infer<typeof workloadLineSchema>;
export type WorkloadFormData = z.infer<typeof workloadFormSchema>;

/**
 * Converts a validated UI WorkloadLine (percentages 0-100) into the
 * OptimizationWorkloadLine format expected by lib/engine.ts (shares 0-1).
 */
export function toEngineWorkloadLine(line: WorkloadLine): OptimizationWorkloadLine {
  const trimmedLabel = line.label?.trim();
  return {
    id: line.id,
    label: trimmedLabel || undefined,
    modelId: line.modelId,
    requestsPerMonth: line.requestsPerMonth,
    inputTokensPerRequest: line.inputTokensPerRequest,
    outputTokensPerRequest: line.outputTokensPerRequest,
    taskType: line.taskType,
    qualityRequirement: line.qualityRequirement,
    repeatedPrefixShare: line.repeatedPrefixPercent / 100,
    batchableShare: line.batchablePercent / 100,
  };
}

export const WORKLOAD_STORAGE_KEY = "meterline:workload-lines:v1";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type LoadWorkloadStatus =
  | "ok"
  | "partial"
  | "empty"
  | "corrupted"
  | "invalid"
  | "unavailable";

export interface LoadWorkloadResult {
  lines: WorkloadLine[] | null;
  droppedCount: number;
  status: LoadWorkloadStatus;
}

/**
 * Parses stored workload lines JSON, keeping any individually valid lines
 * instead of silently discarding the whole array when one entry is invalid.
 */
export function parseStoredWorkloadReport(raw: string | null): LoadWorkloadResult {
  if (!raw || raw.trim() === "") {
    return { lines: null, droppedCount: 0, status: "empty" };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { lines: null, droppedCount: 0, status: "corrupted" };
  }

  if (!Array.isArray(parsed)) {
    return { lines: null, droppedCount: 0, status: "corrupted" };
  }

  if (parsed.length === 0) {
    return { lines: null, droppedCount: 0, status: "empty" };
  }

  const validLines: WorkloadLine[] = [];
  let droppedCount = 0;

  for (const item of parsed) {
    if (validLines.length >= MAX_WORKLOAD_LINES) {
      droppedCount += 1;
      continue;
    }
    const result = workloadLineSchema.safeParse(item);
    if (result.success) {
      validLines.push(result.data);
    } else {
      droppedCount += 1;
    }
  }

  if (validLines.length === 0) {
    return { lines: null, droppedCount, status: "invalid" };
  }

  return {
    lines: validLines,
    droppedCount,
    status: droppedCount > 0 ? "partial" : "ok",
  };
}

/**
 * Safely parses stored workload lines from localStorage JSON.
 * Returns null if storage is empty, corrupted, or contains no valid lines.
 */
export function parseStoredWorkloadLines(raw: string | null): WorkloadLine[] | null {
  return parseStoredWorkloadReport(raw).lines;
}

/**
 * Safely loads and validates workload lines from storage without throwing or logging.
 */
export function loadWorkloadLines(
  storage: Pick<StorageLike, "getItem"> | null | undefined
): LoadWorkloadResult {
  if (!storage) {
    return { lines: null, droppedCount: 0, status: "unavailable" };
  }
  try {
    const raw = storage.getItem(WORKLOAD_STORAGE_KEY);
    return parseStoredWorkloadReport(raw);
  } catch {
    return { lines: null, droppedCount: 0, status: "unavailable" };
  }
}

/**
 * Safely validates and persists workload lines to storage without throwing or logging.
 * Uses the exact same key and array JSON shape as loadWorkloadLines.
 */
export function saveWorkloadLines(
  storage: Pick<StorageLike, "setItem"> | null | undefined,
  lines: readonly WorkloadLine[]
): boolean {
  if (!storage) {
    return false;
  }
  const result = workloadFormSchema.safeParse({ lines });
  if (!result.success) {
    return false;
  }
  try {
    storage.setItem(WORKLOAD_STORAGE_KEY, JSON.stringify(result.data.lines));
    return true;
  } catch {
    return false;
  }
}

/**
 * Safely clears saved workload lines from storage without throwing or logging.
 */
export function clearWorkloadLines(
  storage: Pick<StorageLike, "removeItem"> | null | undefined
): boolean {
  if (!storage) {
    return false;
  }
  try {
    storage.removeItem(WORKLOAD_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function createDefaultWorkloadLine(id: string): WorkloadLine {
  return {
    id,
    label: "",
    provider: "anthropic",
    modelId: "claude-opus-5-6",
    requestsPerMonth: 40_000,
    inputTokensPerRequest: 2_000,
    outputTokensPerRequest: 500,
    taskType: "chat",
    qualityRequirement: "good_enough",
    repeatedPrefixPercent: 40,
    batchablePercent: 0,
  };
}
