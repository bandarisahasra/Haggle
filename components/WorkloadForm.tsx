"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { optimizeWorkload, type OptimizationResult } from "@/lib/engine";
import type { ModelId, ProviderId } from "@/lib/pricing";
import {
  MAX_WORKLOAD_LINES,
  PROVIDER_IDS,
  PROVIDER_LABELS,
  QUALITY_REQUIREMENTS,
  QUALITY_REQUIREMENT_LABELS,
  TASK_TYPES,
  TASK_TYPE_LABELS,
  clearWorkloadLines,
  createDefaultWorkloadLine,
  getDefaultModelForProvider,
  getModelsForProvider,
  loadWorkloadLines,
  saveWorkloadLines,
  toEngineWorkloadLine,
  workloadFormSchema,
  type WorkloadLine,
} from "@/lib/schema";
import { getModelTier, type QualityRequirement, type TaskType } from "@/lib/tiers";

/** Raw form state keeps numeric inputs as strings so clearing a field shows a real error. */
interface WorkloadDraft {
  id: string;
  label: string;
  provider: ProviderId;
  modelId: ModelId;
  requestsPerMonth: string;
  inputTokensPerRequest: string;
  outputTokensPerRequest: string;
  taskType: TaskType;
  qualityRequirement: QualityRequirement;
  repeatedPrefixPercent: string;
  batchablePercent: string;
}

type LineFieldKey = Exclude<keyof WorkloadDraft, "id">;
type LineErrors = Partial<Record<LineFieldKey, string>>;

function lineToDraft(line: WorkloadLine): WorkloadDraft {
  return {
    id: line.id,
    label: line.label ?? "",
    provider: line.provider,
    modelId: line.modelId,
    requestsPerMonth: String(line.requestsPerMonth),
    inputTokensPerRequest: String(line.inputTokensPerRequest),
    outputTokensPerRequest: String(line.outputTokensPerRequest),
    taskType: line.taskType,
    qualityRequirement: line.qualityRequirement,
    repeatedPrefixPercent: String(line.repeatedPrefixPercent),
    batchablePercent: String(line.batchablePercent),
  };
}

function parseNumericInput(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return Number.NaN;
  }
  return Number(trimmed);
}

function draftToCandidate(draft: WorkloadDraft) {
  return {
    id: draft.id,
    label: draft.label,
    provider: draft.provider,
    modelId: draft.modelId,
    requestsPerMonth: parseNumericInput(draft.requestsPerMonth),
    inputTokensPerRequest: parseNumericInput(draft.inputTokensPerRequest),
    outputTokensPerRequest: parseNumericInput(draft.outputTokensPerRequest),
    taskType: draft.taskType,
    qualityRequirement: draft.qualityRequirement,
    repeatedPrefixPercent: parseNumericInput(draft.repeatedPrefixPercent),
    batchablePercent: parseNumericInput(draft.batchablePercent),
  };
}

function createInitialDrafts(): WorkloadDraft[] {
  return [lineToDraft(createDefaultWorkloadLine("line-1"))];
}

function formatTierHint(modelId: ModelId): string {
  const tier = getModelTier(modelId);
  if (tier === "not_recommended") return " (not recommended)";
  if (tier === "unrated") return " (unrated)";
  return ` (Tier ${tier})`;
}

function getNextLineNumber(lines: readonly { id: string }[]): number {
  let max = 0;
  for (const line of lines) {
    const match = /^line-(\d+)$/.exec(line.id);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > max) {
        max = n;
      }
    }
  }
  return max + 1;
}

function getBrowserStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export default function WorkloadForm() {
  const [drafts, setDrafts] = useState<WorkloadDraft[]>(createInitialDrafts);
  const [plainEnglish, setPlainEnglish] = useState("");
  const [result, setResult] = useState<OptimizationResult | null>(null);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  // State (not a ref) so the save effect waits until loaded lines commit to React state.
  const [hydrated, setHydrated] = useState(false);
  const nextIdRef = useRef(2);

  // Hydrate persisted workload lines from localStorage after mount on the client.
  useEffect(() => {
    const loaded = loadWorkloadLines(getBrowserStorage());
    if (loaded.lines && loaded.lines.length > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDrafts(loaded.lines.map(lineToDraft));
      nextIdRef.current = getNextLineNumber(loaded.lines);
      if (loaded.status === "partial" && loaded.droppedCount > 0) {
        setStorageNotice(
          `Loaded ${loaded.lines.length} saved workload ${loaded.lines.length === 1 ? "line" : "lines"}; dropped ${loaded.droppedCount} invalid ${loaded.droppedCount === 1 ? "entry" : "entries"}.`
        );
      }
    } else if (loaded.status === "corrupted" || loaded.status === "invalid") {
      setStorageNotice(
        "Saved workload data was corrupted or invalid and was reset to defaults."
      );
    } else if (loaded.status === "unavailable") {
      setStorageNotice("Browser storage is unavailable; changes will not persist.");
    }
    setHydrated(true);
  }, []);

  // Validate drafts continuously with Zod for live field errors and button gating.
  const validation = useMemo(() => {
    const candidates = drafts.map(draftToCandidate);
    const parsed = workloadFormSchema.safeParse({ lines: candidates });

    const fieldErrors: Record<number, LineErrors> = {};
    let formError: string | null = null;

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === "lines" && typeof issue.path[1] === "number") {
          const idx = issue.path[1];
          const field = issue.path[2] as LineFieldKey | undefined;
          if (field) {
            fieldErrors[idx] = fieldErrors[idx] ?? {};
            if (!fieldErrors[idx][field]) {
              fieldErrors[idx][field] = issue.message;
            }
          } else if (!formError) {
            formError = issue.message;
          }
        } else if (!formError) {
          formError = issue.message;
        }
      }
    }

    return {
      isValid: parsed.success,
      data: parsed.success ? parsed.data.lines : null,
      fieldErrors,
      formError,
    };
  }, [drafts]);

  // Persist valid workload lines only after initial client hydration has committed.
  useEffect(() => {
    if (!hydrated || !validation.data) {
      return;
    }
    saveWorkloadLines(getBrowserStorage(), validation.data);
  }, [hydrated, validation.data]);

  function updateLine(index: number, patch: Partial<WorkloadDraft>) {
    setResult(null);
    setDrafts((prev) =>
      prev.map((line, i) => (i === index ? { ...line, ...patch } : line))
    );
  }

  function handleProviderChange(index: number, provider: ProviderId) {
    updateLine(index, {
      provider,
      modelId: getDefaultModelForProvider(provider),
    });
  }

  function handleAddLine() {
    if (drafts.length >= MAX_WORKLOAD_LINES) return;
    const id = `line-${nextIdRef.current++}`;
    setResult(null);
    setDrafts((prev) => [...prev, lineToDraft(createDefaultWorkloadLine(id))]);
  }

  function handleRemoveLine(index: number) {
    if (drafts.length <= 1) return;
    setResult(null);
    setDrafts((prev) => prev.filter((_, i) => i !== index));
  }

  function handleReset() {
    clearWorkloadLines(getBrowserStorage());
    nextIdRef.current = 2;
    setDrafts(createInitialDrafts());
    setPlainEnglish("");
    setResult(null);
    setStorageNotice(null);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validation.data) return;
    const computed = optimizeWorkload(validation.data.map(toEngineWorkloadLine));
    setResult(computed);
  }

  const inputBaseClass =
    "mt-1 block w-full rounded-lg border bg-white px-3 py-2 text-sm text-zinc-900 shadow-xs transition focus:outline-none focus:ring-2 focus:ring-emerald-600/30";
  const inputValidClass = "border-zinc-300 focus:border-emerald-700";
  const inputErrorClass = "border-red-500 focus:border-red-600 focus:ring-red-600/20";

  return (
    <div className="space-y-8">
      {/* Plain-English intake placeholder (AI part comes later) */}
      <section
        aria-labelledby="intake-heading"
        className="rounded-xl border border-zinc-200 bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            id="intake-heading"
            htmlFor="plain-english-intake"
            className="text-base font-semibold text-zinc-900"
          >
            Or describe your workload in plain English
          </label>
          <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-600">
            Coming soon
          </span>
        </div>
        <textarea
          id="plain-english-intake"
          rows={3}
          value={plainEnglish}
          onChange={(e) => setPlainEnglish(e.target.value)}
          placeholder='e.g. "We run a support bot on Claude Opus, about 40k chats a month with a long system prompt, and a nightly job that tags 200k tickets."'
          aria-describedby="plain-english-help"
          className="mt-3 block w-full rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
        />
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p id="plain-english-help" className="text-xs text-zinc-600">
            AI intake is coming soon. For now, fill in your workload lines below.
          </p>
          <button
            type="button"
            disabled
            className="inline-flex cursor-not-allowed items-center justify-center rounded-lg border border-zinc-200 bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-400"
          >
            Fill in for me
          </button>
        </div>
      </section>

      {storageNotice && (
        <div
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          {storageNotice}
        </div>
      )}

      {/* Manual workload form */}
      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900">Your LLM workloads</h2>
            <p className="text-sm text-zinc-600">
              Add one line per job (for example, support chat plus nightly ticket tagging).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={handleAddLine}
              disabled={drafts.length >= MAX_WORKLOAD_LINES}
              className="rounded-lg border border-emerald-700 bg-white px-3.5 py-2 text-sm font-medium text-emerald-800 transition hover:bg-emerald-50 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 disabled:cursor-not-allowed disabled:opacity-50"
            >
              + Add workload line
            </button>
          </div>
        </div>

        {validation.formError && (
          <p role="alert" className="text-sm font-medium text-red-600">
            {validation.formError}
          </p>
        )}

        <div className="space-y-5">
          {drafts.map((line, index) => {
            const errors = validation.fieldErrors[index] ?? {};
            const models = getModelsForProvider(line.provider);
            const prefix = `line-${index}`;

            return (
              <fieldset
                key={line.id}
                className="rounded-xl border border-zinc-200 bg-white p-5 shadow-xs sm:p-6"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
                  <legend className="text-sm font-semibold text-zinc-900">
                    Workload {index + 1}
                    {line.label.trim() ? ` — ${line.label.trim()}` : ""}
                  </legend>
                  <button
                    type="button"
                    onClick={() => handleRemoveLine(index)}
                    disabled={drafts.length <= 1}
                    aria-label={`Remove workload ${index + 1}`}
                    className="rounded-md px-2.5 py-1 text-xs font-medium text-zinc-600 transition hover:bg-red-50 hover:text-red-700 focus:outline-none focus:ring-2 focus:ring-red-600/20 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-zinc-600"
                  >
                    Remove
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {/* Optional label */}
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label
                      htmlFor={`${prefix}-label`}
                      className="block text-sm font-medium text-zinc-700"
                    >
                      Workload name <span className="font-normal text-zinc-400">(optional)</span>
                    </label>
                    <input
                      id={`${prefix}-label`}
                      type="text"
                      value={line.label}
                      onChange={(e) => updateLine(index, { label: e.target.value })}
                      placeholder="e.g. Support chatbot"
                      aria-invalid={Boolean(errors.label)}
                      aria-describedby={errors.label ? `${prefix}-label-error` : undefined}
                      className={`${inputBaseClass} ${errors.label ? inputErrorClass : inputValidClass}`}
                    />
                    {errors.label && (
                      <p
                        id={`${prefix}-label-error`}
                        role="alert"
                        className="mt-1 text-xs font-medium text-red-600"
                      >
                        {errors.label}
                      </p>
                    )}
                  </div>

                  {/* Provider */}
                  <div>
                    <label
                      htmlFor={`${prefix}-provider`}
                      className="block text-sm font-medium text-zinc-700"
                    >
                      Provider
                    </label>
                    <select
                      id={`${prefix}-provider`}
                      value={line.provider}
                      onChange={(e) =>
                        handleProviderChange(index, e.target.value as ProviderId)
                      }
                      aria-invalid={Boolean(errors.provider)}
                      aria-describedby={
                        errors.provider ? `${prefix}-provider-error` : undefined
                      }
                      className={`${inputBaseClass} ${errors.provider ? inputErrorClass : inputValidClass}`}
                    >
                      {PROVIDER_IDS.map((providerId) => (
                        <option key={providerId} value={providerId}>
                          {PROVIDER_LABELS[providerId]}
                        </option>
                      ))}
                    </select>
                    {errors.provider && (
                      <p
                        id={`${prefix}-provider-error`}
                        role="alert"
                        className="mt-1 text-xs font-medium text-red-600"
                      >
                        {errors.provider}
                      </p>
                    )}
                  </div>

                  {/* Model (filtered to chosen provider) */}
                  <div className="lg:col-span-2">
                    <label
                      htmlFor={`${prefix}-model`}
                      className="block text-sm font-medium text-zinc-700"
                    >
                      Model
                    </label>
                    <select
                      id={`${prefix}-model`}
                      value={line.modelId}
                      onChange={(e) =>
                        updateLine(index, { modelId: e.target.value as ModelId })
                      }
                      aria-invalid={Boolean(errors.modelId)}
                      aria-describedby={errors.modelId ? `${prefix}-model-error` : undefined}
                      className={`${inputBaseClass} ${errors.modelId ? inputErrorClass : inputValidClass}`}
                    >
                      {models.map((model) => (
                        <option key={model.id} value={model.id}>
                          {model.displayName}
                          {formatTierHint(model.id)} — ${model.standard.inputPerMillion}/$
                          {model.standard.outputPerMillion} per 1M
                        </option>
                      ))}
                    </select>
                    {errors.modelId && (
                      <p
                        id={`${prefix}-model-error`}
                        role="alert"
                        className="mt-1 text-xs font-medium text-red-600"
                      >
                        {errors.modelId}
                      </p>
                    )}
                  </div>

                  {/* Requests per month */}
                  <div>
                    <label
                      htmlFor={`${prefix}-requests`}
                      className="block text-sm font-medium text-zinc-700"
                    >
                      Requests per month
                    </label>
                    <input
                      id={`${prefix}-requests`}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1}
                      value={line.requestsPerMonth}
                      onChange={(e) =>
                        updateLine(index, { requestsPerMonth: e.target.value })
                      }
                      aria-invalid={Boolean(errors.requestsPerMonth)}
                      aria-describedby={
                        errors.requestsPerMonth ? `${prefix}-requests-error` : undefined
                      }
                      className={`${inputBaseClass} tabular-nums ${errors.requestsPerMonth ? inputErrorClass : inputValidClass}`}
                    />
                    {errors.requestsPerMonth && (
                      <p
                        id={`${prefix}-requests-error`}
                        role="alert"
                        className="mt-1 text-xs font-medium text-red-600"
                      >
                        {errors.requestsPerMonth}
                      </p>
                    )}
                  </div>

                  {/* Average input tokens */}
                  <div>
                    <label
                      htmlFor={`${prefix}-input-tokens`}
                      className="block text-sm font-medium text-zinc-700"
                    >
                      Avg input tokens / request
                    </label>
                    <input
                      id={`${prefix}-input-tokens`}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1}
                      value={line.inputTokensPerRequest}
                      onChange={(e) =>
                        updateLine(index, { inputTokensPerRequest: e.target.value })
                      }
                      aria-invalid={Boolean(errors.inputTokensPerRequest)}
                      aria-describedby={
                        errors.inputTokensPerRequest
                          ? `${prefix}-input-tokens-error`
                          : undefined
                      }
                      className={`${inputBaseClass} tabular-nums ${errors.inputTokensPerRequest ? inputErrorClass : inputValidClass}`}
                    />
                    {errors.inputTokensPerRequest && (
                      <p
                        id={`${prefix}-input-tokens-error`}
                        role="alert"
                        className="mt-1 text-xs font-medium text-red-600"
                      >
                        {errors.inputTokensPerRequest}
                      </p>
                    )}
                  </div>

                  {/* Average output tokens */}
                  <div>
                    <label
                      htmlFor={`${prefix}-output-tokens`}
                      className="block text-sm font-medium text-zinc-700"
                    >
                      Avg output tokens / request
                    </label>
                    <input
                      id={`${prefix}-output-tokens`}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1}
                      value={line.outputTokensPerRequest}
                      onChange={(e) =>
                        updateLine(index, { outputTokensPerRequest: e.target.value })
                      }
                      aria-invalid={Boolean(errors.outputTokensPerRequest)}
                      aria-describedby={
                        errors.outputTokensPerRequest
                          ? `${prefix}-output-tokens-error`
                          : undefined
                      }
                      className={`${inputBaseClass} tabular-nums ${errors.outputTokensPerRequest ? inputErrorClass : inputValidClass}`}
                    />
                    {errors.outputTokensPerRequest && (
                      <p
                        id={`${prefix}-output-tokens-error`}
                        role="alert"
                        className="mt-1 text-xs font-medium text-red-600"
                      >
                        {errors.outputTokensPerRequest}
                      </p>
                    )}
                  </div>

                  {/* Task type */}
                  <div>
                    <label
                      htmlFor={`${prefix}-task`}
                      className="block text-sm font-medium text-zinc-700"
                    >
                      Task type
                    </label>
                    <select
                      id={`${prefix}-task`}
                      value={line.taskType}
                      onChange={(e) =>
                        updateLine(index, { taskType: e.target.value as TaskType })
                      }
                      aria-invalid={Boolean(errors.taskType)}
                      aria-describedby={errors.taskType ? `${prefix}-task-error` : undefined}
                      className={`${inputBaseClass} ${errors.taskType ? inputErrorClass : inputValidClass}`}
                    >
                      {TASK_TYPES.map((task) => (
                        <option key={task} value={task}>
                          {TASK_TYPE_LABELS[task]}
                        </option>
                      ))}
                    </select>
                    {errors.taskType && (
                      <p
                        id={`${prefix}-task-error`}
                        role="alert"
                        className="mt-1 text-xs font-medium text-red-600"
                      >
                        {errors.taskType}
                      </p>
                    )}
                  </div>

                  {/* Quality requirement */}
                  <div>
                    <label
                      htmlFor={`${prefix}-quality`}
                      className="block text-sm font-medium text-zinc-700"
                    >
                      Quality requirement
                    </label>
                    <select
                      id={`${prefix}-quality`}
                      value={line.qualityRequirement}
                      onChange={(e) =>
                        updateLine(index, {
                          qualityRequirement: e.target.value as QualityRequirement,
                        })
                      }
                      aria-invalid={Boolean(errors.qualityRequirement)}
                      aria-describedby={
                        errors.qualityRequirement ? `${prefix}-quality-error` : undefined
                      }
                      className={`${inputBaseClass} ${errors.qualityRequirement ? inputErrorClass : inputValidClass}`}
                    >
                      {QUALITY_REQUIREMENTS.map((req) => (
                        <option key={req} value={req}>
                          {QUALITY_REQUIREMENT_LABELS[req]}
                        </option>
                      ))}
                    </select>
                    {errors.qualityRequirement && (
                      <p
                        id={`${prefix}-quality-error`}
                        role="alert"
                        className="mt-1 text-xs font-medium text-red-600"
                      >
                        {errors.qualityRequirement}
                      </p>
                    )}
                  </div>

                  {/* Repeated prefix % */}
                  <div>
                    <label
                      htmlFor={`${prefix}-prefix-pct`}
                      className="block text-sm font-medium text-zinc-700"
                    >
                      Repeated prefix (%)
                    </label>
                    <input
                      id={`${prefix}-prefix-pct`}
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={100}
                      step="any"
                      value={line.repeatedPrefixPercent}
                      onChange={(e) =>
                        updateLine(index, { repeatedPrefixPercent: e.target.value })
                      }
                      aria-invalid={Boolean(errors.repeatedPrefixPercent)}
                      aria-describedby={
                        errors.repeatedPrefixPercent
                          ? `${prefix}-prefix-pct-error`
                          : `${prefix}-prefix-pct-help`
                      }
                      className={`${inputBaseClass} tabular-nums ${errors.repeatedPrefixPercent ? inputErrorClass : inputValidClass}`}
                    />
                    {errors.repeatedPrefixPercent ? (
                      <p
                        id={`${prefix}-prefix-pct-error`}
                        role="alert"
                        className="mt-1 text-xs font-medium text-red-600"
                      >
                        {errors.repeatedPrefixPercent}
                      </p>
                    ) : (
                      <p
                        id={`${prefix}-prefix-pct-help`}
                        className="mt-1 text-xs text-zinc-500"
                      >
                        System prompt or shared context (for caching).
                      </p>
                    )}
                  </div>

                  {/* Batchable % */}
                  <div className="sm:col-span-2 lg:col-span-1">
                    <label
                      htmlFor={`${prefix}-batch-pct`}
                      className="block text-sm font-medium text-zinc-700"
                    >
                      Can wait up to 24h (%)
                    </label>
                    <input
                      id={`${prefix}-batch-pct`}
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={100}
                      step="any"
                      value={line.batchablePercent}
                      onChange={(e) =>
                        updateLine(index, { batchablePercent: e.target.value })
                      }
                      aria-invalid={Boolean(errors.batchablePercent)}
                      aria-describedby={
                        errors.batchablePercent
                          ? `${prefix}-batch-pct-error`
                          : `${prefix}-batch-pct-help`
                      }
                      className={`${inputBaseClass} tabular-nums ${errors.batchablePercent ? inputErrorClass : inputValidClass}`}
                    />
                    {errors.batchablePercent ? (
                      <p
                        id={`${prefix}-batch-pct-error`}
                        role="alert"
                        className="mt-1 text-xs font-medium text-red-600"
                      >
                        {errors.batchablePercent}
                      </p>
                    ) : (
                      <p
                        id={`${prefix}-batch-pct-help`}
                        className="mt-1 text-xs text-zinc-500"
                      >
                        Share eligible for batch pricing.
                      </p>
                    )}
                  </div>
                </div>
              </fieldset>
            );
          })}
        </div>

        {/* Submit row */}
        <div className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-zinc-600">
            {validation.isValid
              ? `${drafts.length} valid workload ${drafts.length === 1 ? "line" : "lines"} ready. Changes save automatically in your browser.`
              : "Fix the highlighted fields above to calculate savings."}
          </p>
          <button
            type="submit"
            disabled={!validation.isValid}
            className="inline-flex items-center justify-center rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/40 disabled:cursor-not-allowed disabled:bg-zinc-300 disabled:text-zinc-500"
          >
            Calculate savings
          </button>
        </div>
      </form>

      {/* Temporary raw JSON output (replaced by results page next) */}
      {result && (
        <section
          aria-labelledby="raw-output-heading"
          aria-live="polite"
          className="rounded-xl border border-zinc-200 bg-zinc-950 p-5 text-zinc-100 shadow-xs sm:p-6"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 id="raw-output-heading" className="text-sm font-semibold text-emerald-400">
              Engine output (raw JSON preview)
            </h2>
            <span className="text-xs text-zinc-400">
              Formatted results view coming next
            </span>
          </div>
          <pre className="max-h-[32rem] overflow-auto rounded-lg bg-zinc-900 p-4 font-mono text-xs leading-relaxed text-zinc-200">
            <code>{JSON.stringify(result, null, 2)}</code>
          </pre>
        </section>
      )}
    </div>
  );
}
