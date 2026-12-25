
import { GoogleGenAI, type Schema } from "@google/genai";
import {
  estimateIntakeCostUsd,
  getSharedIntakeLimiter,
  isIntakeEnabledFromEnv,
  type IntakeLimiterStore,
} from "../limits";
import { buildIntakeUserPrompt, INTAKE_SYSTEM_INSTRUCTION } from "./prompt";
import {
  INTAKE_GEMINI_RESPONSE_SCHEMA,
  intakeRequestSchema,
  parseIntakeOutput,
  type IntakeOutput,
} from "./schema";

export const DEFAULT_INTAKE_MODEL = "gemini-helium";
export const INTAKE_TIMEOUT_MS = 10_000;
export const INTAKE_MAX_OUTPUT_TOKENS = 1_200;
export const INTAKE_FALLBACK_MESSAGE =
  "AI intake isn't available right now. Please fill in the form below.";

export type IntakeErrorCode =
  | "INVALID_INPUT"
  | "INTAKE_DISABLED"
  | "MISSING_API_KEY"
  | "RATE_LIMITED"
  | "SPEND_CAP_REACHED"
  | "TIMEOUT"
  | "UPSTREAM_ERROR"
  | "INVALID_MODEL_OUTPUT";

export interface IntakeCallResponse {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

export type IntakeGenerator = (params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  userPrompt: string;
  signal: AbortSignal;
}) => Promise<IntakeCallResponse>;

export interface IntakeHandlerDeps {
  limiter?: IntakeLimiterStore;
  env?: NodeJS.ProcessEnv;
  generate?: IntakeGenerator;
  nowMs?: () => number;
  timeoutMs?: number;
}

export interface IntakeSuccessPayload {
  ok: true;
  data: IntakeOutput;
}

export interface IntakeErrorPayload {
  ok: false;
  errorCode: IntakeErrorCode;
  message: string;
}

export const defaultGeminiGenerator: IntakeGenerator = async ({
  apiKey,
  model,
  systemInstruction,
  userPrompt,
  signal,
}) => {
  const ai = new GoogleGenAI({ apiKey });

  const response = await ai.models.generateContent({
    model,
    contents: userPrompt,
    config: {
      systemInstruction,
      temperature: 0,
      maxOutputTokens: INTAKE_MAX_OUTPUT_TOKENS,
      responseMimeType: "application/json",
      responseSchema: INTAKE_GEMINI_RESPONSE_SCHEMA as unknown as Schema,
      abortSignal: signal,
    },
  });

  return {
    text: response.text ?? "",
    inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
    outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
  };
};

export function extractClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");

  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }

  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  return "unknown";
}

function extractHttpStatus(err: unknown): number | undefined {
  if (!err || typeof err !== "object") return undefined;
  const record = err as Record<string, unknown>;
  for (const key of ["status", "statusCode"]) {
    const val = record[key];
    if (typeof val === "number" && Number.isInteger(val) && val >= 100 && val <= 599) {
      return val;
    }
  }
  const resp = record.response;
  if (resp && typeof resp === "object") {
    const status = (resp as Record<string, unknown>).status;
    if (typeof status === "number" && Number.isInteger(status) && status >= 100 && status <= 599) {
      return status;
    }
  }
  return undefined;
}

function errorResponse(
  status: number,
  errorCode: IntakeErrorCode,
  message: string
): Response {
  const body: IntakeErrorPayload = { ok: false, errorCode, message };
  return Response.json(body, { status });
}

export async function handleIntakePost(
  request: Request,
  deps: IntakeHandlerDeps = {}
): Promise<Response> {
  const env = deps.env ?? process.env;
  const limiter = deps.limiter ?? getSharedIntakeLimiter();
  const generate = deps.generate ?? defaultGeminiGenerator;
  const nowMs = deps.nowMs ?? Date.now;
  const timeoutMs = deps.timeoutMs ?? INTAKE_TIMEOUT_MS;

  if (!isIntakeEnabledFromEnv(env)) {
    return errorResponse(503, "INTAKE_DISABLED", INTAKE_FALLBACK_MESSAGE);
  }

  const apiKey = env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    return errorResponse(503, "MISSING_API_KEY", INTAKE_FALLBACK_MESSAGE);
  }

  let rawBody: unknown;

  try {
    rawBody = await request.json();
  } catch {
    return errorResponse(400, "INVALID_INPUT", "Invalid JSON request body.");
  }

  const parsedInput = intakeRequestSchema.safeParse(rawBody);

  if (!parsedInput.success) {
    const msg =
      parsedInput.error.issues[0]?.message ??
      "Please provide a valid workload description.";

    return errorResponse(400, "INVALID_INPUT", msg);
  }

  const ip = extractClientIp(request.headers);
  const currentNow = nowMs();
  const limitCheck = limiter.checkAndReserve(ip, currentNow);

  if (!limitCheck.allowed) {
    const code: IntakeErrorCode =
      limitCheck.reason === "daily_spend_cap"
        ? "SPEND_CAP_REACHED"
        : "RATE_LIMITED";

    return errorResponse(429, code, INTAKE_FALLBACK_MESSAGE);
  }

  const model = env.INTAKE_MODEL?.trim() || DEFAULT_INTAKE_MODEL;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let llmResult: IntakeCallResponse;

  try {
    llmResult = await generate({
      apiKey,
      model,
      systemInstruction: INTAKE_SYSTEM_INSTRUCTION,
      userPrompt: buildIntakeUserPrompt(parsedInput.data.text),
      signal: controller.signal,
    });
  } catch (err) {
    const isAbort =
      controller.signal.aborted ||
      (err instanceof Error && err.name === "AbortError");
    const logCode = isAbort ? "timeout" : "api_error";
    const httpStatus = isAbort ? undefined : extractHttpStatus(err);
    console.error(
      httpStatus !== undefined
        ? `intake_error: ${logCode} status=${httpStatus}`
        : `intake_error: ${logCode}`
    );

    if (isAbort) {
      return errorResponse(504, "TIMEOUT", INTAKE_FALLBACK_MESSAGE);
    }

    return errorResponse(502, "UPSTREAM_ERROR", INTAKE_FALLBACK_MESSAGE);
  } finally {
    clearTimeout(timer);
  }

  const costUsd = estimateIntakeCostUsd(
    llmResult.inputTokens,
    llmResult.outputTokens
  );

  limiter.recordCost(costUsd, nowMs());

  const validated = parseIntakeOutput(llmResult.text);

  if (!validated.success) {
    return errorResponse(502, "INVALID_MODEL_OUTPUT", INTAKE_FALLBACK_MESSAGE);
  }

  const payload: IntakeSuccessPayload = {
    ok: true,
    data: validated.data,
  };

  return Response.json(payload, { status: 200 });
}
