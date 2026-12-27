"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { IntakeErrorPayload, IntakeSuccessPayload } from "@/lib/intake/handler";
import {
  MAX_INTAKE_TEXT_LENGTH,
  computeAveragesFromMonthlyTotals,
  intakeLineToDraft,
  type FieldOrigin,
  type FieldOrigins,
  type InferredFieldKey,
  type MonthlyTokenTotals,
  type WorkloadDraft,
} from "@/lib/intake/schema";
import { MODEL_PRICING, type ModelId, type ProviderId } from "@/lib/pricing";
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
  workloadFormSchema,
  type WorkloadLine,
} from "@/lib/schema";
import { getModelTier, type QualityRequirement, type TaskType } from "@/lib/tiers";

type LineFieldKey = Exclude<keyof WorkloadDraft, "id">;
type LineErrors = Partial<Record<LineFieldKey, string>>;

const ASSUMED_ZERO_LABEL =
  "Assumed 0% (not stated), so caching/batch savings are not counted until you enter a value";

const FALLBACK_MESSAGE =
  "AI intake isn't available right now. Please fill in the form below.";
const NEEDED_MESSAGE = "Needed before calculating";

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

function formatMonthlyTotalsNote(totals: MonthlyTokenTotals): string | null {
  const fmt = (n: number) => n.toLocaleString("en-US");
  if (totals.input !== null && totals.output !== null) {
    return `You mentioned about ${fmt(totals.input)} input and ${fmt(totals.output)} output tokens per month.`;
  }
  if (totals.input !== null) {
    return `You mentioned about ${fmt(totals.input)} input tokens per month.`;
  }
  if (totals.output !== null) {
    return `You mentioned about ${fmt(totals.output)} output tokens per month.`;
  }
  return null;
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

function FieldBadge({ origin }: { origin?: FieldOrigin }) {
  if (!origin || origin === "assumed_zero") return null;
  if (origin === "calculated") {
    return (
      <span className="ml-1.5 inline-block rounded bg-sky-100 px-1.5 py-0.5 text-[11px] font-medium text-sky-900">
        calculated from your monthly totals
      </span>
    );
  }
  return (
    <span className="ml-1.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-900">
      inferred
    </span>
  );
}

export default function WorkloadForm() {
  const router = useRouter();
  const [drafts, setDrafts] = useState<WorkloadDraft[]>(createInitialDrafts);
  const [originsByLine, setOriginsByLine] = useState<Record<string, FieldOrigins>>({});
  const [notesByLine, setNotesByLine] = useState<Record<string, string>>({});
  const [secondaryTasksByLine, setSecondaryTasksByLine] = useState<
    Record<string, string[]>
  >({});
  const [originalModelByLine, setOriginalModelByLine] = useState<
    Record<string, string>
  >({});
  const [suggestedModelByLine, setSuggestedModelByLine] = useState<
    Record<string, ModelId>
  >({});
  const [monthlyTotalsByLine, setMonthlyTotalsByLine] = useState<
    Record<string, MonthlyTokenTotals>
  >({});
  const [plainEnglish, setPlainEnglish] = useState("");
  const [intakeLoading, setIntakeLoading] = useState(false);
  const [intakeError, setIntakeError] = useState<string | null>(null);
  const [reviewBanner, setReviewBanner] = useState(false);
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
              const rawVal = drafts[idx]?.[field];
              fieldErrors[idx][field] =
                typeof rawVal === "string" && rawVal.trim() === ""
                  ? NEEDED_MESSAGE
                  : issue.message;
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
    const targetId = drafts[index]?.id;
    setDrafts((prev) =>
      prev.map((line, i) => (i === index ? { ...line, ...patch } : line))
    );
    if (targetId) {
      setOriginsByLine((prev) => {
        const current = prev[targetId];
        if (!current) return prev;
        const nextOrigins: FieldOrigins = { ...current };
        for (const key of Object.keys(patch) as LineFieldKey[]) {
          if (key in nextOrigins) {
            delete nextOrigins[key as InferredFieldKey];
          }
        }
        return { ...prev, [targetId]: nextOrigins };
      });
    }
  }

  function handleProviderChange(index: number, provider: ProviderId | "") {
    if (provider === "") {
      updateLine(index, { provider: "", modelId: "" });
      return;
    }
    updateLine(index, {
      provider,
      modelId: getDefaultModelForProvider(provider),
    });
  }

  function handleCalculateAveragesFromTotals(index: number, rawRequests?: string) {
    const draft = drafts[index];
    if (!draft) return;
    const totals = monthlyTotalsByLine[draft.id];
    const reqText = rawRequests ?? draft.requestsPerMonth;
    const reqs = parseNumericInput(reqText);
    if (!totals || !Number.isFinite(reqs) || reqs <= 0) return;

    const { inputTokensPerRequest, outputTokensPerRequest } =
      computeAveragesFromMonthlyTotals(totals, reqs);

    const patch: Partial<WorkloadDraft> = {
      requestsPerMonth: String(Math.round(reqs)),
    };
    const calculatedFields: InferredFieldKey[] = [];

    if (inputTokensPerRequest !== null) {
      patch.inputTokensPerRequest = String(inputTokensPerRequest);
      calculatedFields.push("inputTokensPerRequest");
    }
    if (outputTokensPerRequest !== null) {
      patch.outputTokensPerRequest = String(outputTokensPerRequest);
      calculatedFields.push("outputTokensPerRequest");
    }

    setDrafts((prev) =>
      prev.map((line, i) => (i === index ? { ...line, ...patch } : line))
    );
    setOriginsByLine((prev) => {
      const next = { ...(prev[draft.id] ?? {}) };
      delete next.requestsPerMonth;
      for (const f of calculatedFields) {
        next[f] = "calculated";
      }
      return { ...prev, [draft.id]: next };
    });
  }

  function handleAddLine() {
    if (drafts.length >= MAX_WORKLOAD_LINES) return;
    const id = `line-${nextIdRef.current++}`;
    setDrafts((prev) => [...prev, lineToDraft(createDefaultWorkloadLine(id))]);
  }

  function handleRemoveLine(index: number) {
    if (drafts.length <= 1) return;
    const removedId = drafts[index]?.id;
    setDrafts((prev) => prev.filter((_, i) => i !== index));
    if (removedId) {
      setOriginsByLine((prev) => {
        const copy = { ...prev };
        delete copy[removedId];
        return copy;
      });
      setNotesByLine((prev) => {
        const copy = { ...prev };
        delete copy[removedId];
        return copy;
      });
      setSecondaryTasksByLine((prev) => {
        const copy = { ...prev };
        delete copy[removedId];
        return copy;
      });
      setOriginalModelByLine((prev) => {
        const copy = { ...prev };
        delete copy[removedId];
        return copy;
      });
      setSuggestedModelByLine((prev) => {
        const copy = { ...prev };
        delete copy[removedId];
        return copy;
      });
      setMonthlyTotalsByLine((prev) => {
        const copy = { ...prev };
        delete copy[removedId];
        return copy;
      });
    }
  }

  function handleReset() {
    clearWorkloadLines(getBrowserStorage());
    nextIdRef.current = 2;
    setDrafts(createInitialDrafts());
    setOriginsByLine({});
    setNotesByLine({});
    setSecondaryTasksByLine({});
    setOriginalModelByLine({});
    setSuggestedModelByLine({});
    setMonthlyTotalsByLine({});
    setPlainEnglish("");
    setIntakeError(null);
    setReviewBanner(false);
    setStorageNotice(null);
  }

  async function handleIntakeFill() {
    const trimmed = plainEnglish.trim();
    if (!trimmed) {
      setIntakeError("Enter a short description of your workload first.");
      return;
    }
    if (trimmed.length > MAX_INTAKE_TEXT_LENGTH) {
      setIntakeError(
        `Description must be ${MAX_INTAKE_TEXT_LENGTH.toLocaleString("en-US")} characters or fewer.`
      );
      return;
    }

    setIntakeLoading(true);
    setIntakeError(null);
    setReviewBanner(false);

    try {
      const response = await fetch("/api/intake", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: trimmed }),
      });
      const json = (await response.json()) as IntakeSuccessPayload | IntakeErrorPayload;
      if (!response.ok || !json.ok) {
        setIntakeError(
          !json.ok && json.errorCode === "INVALID_INPUT"
            ? json.message
            : FALLBACK_MESSAGE
        );
        return;
      }

      const nextDrafts: WorkloadDraft[] = [];
      const nextOrigins: Record<string, FieldOrigins> = {};
      const nextNotes: Record<string, string> = {};
      const nextSecondaryTasks: Record<string, string[]> = {};
      const nextOrigModel: Record<string, string> = {};
      const nextSuggestedModel: Record<string, ModelId> = {};
      const nextMonthlyTotals: Record<string, MonthlyTokenTotals> = {};

      for (const extracted of json.data.lines.slice(0, MAX_WORKLOAD_LINES)) {
        const id = `line-${nextIdRef.current++}`;
        const converted = intakeLineToDraft(extracted, id);
        nextDrafts.push(converted.draft);
        nextOrigins[id] = converted.origins;
        if (converted.note) nextNotes[id] = converted.note;
        if (converted.secondaryTasks.length > 0) {
          nextSecondaryTasks[id] = converted.secondaryTasks;
        }
        if (converted.originalModelText) {
          nextOrigModel[id] = converted.originalModelText;
        }
        if (converted.suggestedModelId) {
          nextSuggestedModel[id] = converted.suggestedModelId;
        }
        if (converted.monthlyTotals) {
          nextMonthlyTotals[id] = converted.monthlyTotals;
        }
      }

      if (nextDrafts.length > 0) {
        setDrafts(nextDrafts);
        setOriginsByLine(nextOrigins);
        setNotesByLine(nextNotes);
        setSecondaryTasksByLine(nextSecondaryTasks);
        setOriginalModelByLine(nextOrigModel);
        setSuggestedModelByLine(nextSuggestedModel);
        setMonthlyTotalsByLine(nextMonthlyTotals);
        setReviewBanner(true);
      } else {
        setIntakeError(FALLBACK_MESSAGE);
      }
    } catch {
      setIntakeError(FALLBACK_MESSAGE);
    } finally {
      setIntakeLoading(false);
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validation.data) return;
    saveWorkloadLines(getBrowserStorage(), validation.data);
    router.push("/results");
  }

  const inputBaseClass =
    "mt-1 block w-full rounded-lg border bg-white px-3 py-2 text-sm text-zinc-900 shadow-xs transition focus:outline-none focus:ring-2 focus:ring-emerald-600/30";
  const inputValidClass = "border-zinc-300 focus:border-emerald-700";
  const inputErrorClass =
    "border-amber-500 bg-amber-50/40 focus:border-amber-600 focus:ring-amber-600/20";

  return (
    <div className="space-y-8">
      {/* Plain-English intake */}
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
          <span className="text-xs text-zinc-500 tabular-nums">
            {plainEnglish.length} / {MAX_INTAKE_TEXT_LENGTH}
          </span>
        </div>
        <textarea
          id="plain-english-intake"
          rows={3}
          maxLength={MAX_INTAKE_TEXT_LENGTH}
          value={plainEnglish}
          onChange={(e) => {
            setPlainEnglish(e.target.value);
            if (intakeError) setIntakeError(null);
          }}
          placeholder='e.g. "We run a support bot on Claude Opus, about 40k chats a month with a long system prompt, and a nightly job that tags 200k tickets."'
          aria-describedby="plain-english-help"
          className="mt-3 block w-full rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
        />
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p id="plain-english-help" className="text-xs text-zinc-600">
            AI extracts structured fields for you to review — all cost math runs locally in
            code.
          </p>
          <button
            type="button"
            onClick={handleIntakeFill}
            disabled={intakeLoading}
            className="inline-flex items-center justify-center rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-zinc-700/40 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {intakeLoading ? "Filling in…" : "Fill in for me"}
          </button>
        </div>

        {intakeError && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-sm font-medium text-amber-950"
          >
            {intakeError}
          </div>
        )}
      </section>

      <p
        role="note"
        className="rounded-lg border border-zinc-200 bg-zinc-100/80 px-3.5 py-2 text-xs text-zinc-700"
      >
        Haggle never asks for API keys or your real prompts. Enter model names and
        approximate volumes only.
      </p>

      {reviewBanner && (
        <div
          role="status"
          className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-950"
        >
          Review these values before calculating. Empty required fields are marked{" "}
          <span className="font-semibold text-amber-900">{NEEDED_MESSAGE}</span>, and
          estimated fields clear their{" "}
          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-900">
            inferred
          </span>{" "}
          badge when edited.
        </div>
      )}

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
            const origins = originsByLine[line.id] ?? {};
            const intakeNote = notesByLine[line.id];
            const secondaryTasks = secondaryTasksByLine[line.id] ?? [];
            const originalModelText = originalModelByLine[line.id];
            const suggestedModelId = suggestedModelByLine[line.id];
            const monthlyTotals = monthlyTotalsByLine[line.id];
            const monthlyTotalsNote = monthlyTotals
              ? formatMonthlyTotalsNote(monthlyTotals)
              : null;
            const parsedRequests = parseNumericInput(line.requestsPerMonth);
            const canCalculateAverages =
              Boolean(monthlyTotals) &&
              Number.isFinite(parsedRequests) &&
              parsedRequests > 0;
            const models = line.provider ? getModelsForProvider(line.provider) : [];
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

                {(originalModelText || intakeNote || monthlyTotalsNote) && (
                  <div className="mb-4 space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs text-zinc-700">
                    {originalModelText && (
                      <p>
                        <strong className="font-semibold text-zinc-900">
                          You said: {originalModelText}
                        </strong>
                        {suggestedModelId && line.modelId === "" && (
                          <span className="ml-1.5 text-amber-900">
                            — Closest supported match:{" "}
                            <strong>{MODEL_PRICING[suggestedModelId].displayName}</strong>.
                            Select a model below to confirm.
                          </span>
                        )}
                      </p>
                    )}
                    {intakeNote && <p>{intakeNote}</p>}
                    {monthlyTotalsNote && (
                      <div className="space-y-2 border-t border-zinc-200 pt-2">
                        <p className="font-medium text-zinc-800">{monthlyTotalsNote}</p>
                        {!canCalculateAverages ? (
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                            <label
                              htmlFor={`${prefix}-monthly-helper-reqs`}
                              className="font-medium text-zinc-900"
                            >
                              You gave monthly totals. Roughly how many requests per month
                              is that?
                            </label>
                            <input
                              id={`${prefix}-monthly-helper-reqs`}
                              type="number"
                              inputMode="numeric"
                              min={1}
                              step={1}
                              placeholder="e.g. 10000"
                              value={line.requestsPerMonth}
                              onChange={(e) => {
                                const val = e.target.value;
                                const n = parseNumericInput(val);
                                if (Number.isFinite(n) && n > 0) {
                                  handleCalculateAveragesFromTotals(index, val);
                                } else {
                                  updateLine(index, { requestsPerMonth: val });
                                }
                              }}
                              className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs text-zinc-900 tabular-nums focus:border-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-600/30 sm:w-40"
                            />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleCalculateAveragesFromTotals(index)}
                            className="inline-flex shrink-0 items-center justify-center rounded-md border border-sky-700 bg-white px-2.5 py-1 text-xs font-medium text-sky-900 transition hover:bg-sky-50 focus:outline-none focus:ring-2 focus:ring-sky-600/30"
                          >
                            Recalculate per-request averages from monthly totals
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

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
                        className="mt-1 text-xs font-medium text-amber-800"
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
                      <FieldBadge origin={origins.provider} />
                    </label>
                    <select
                      id={`${prefix}-provider`}
                      value={line.provider}
                      onChange={(e) =>
                        handleProviderChange(index, e.target.value as ProviderId | "")
                      }
                      aria-invalid={Boolean(errors.provider)}
                      aria-describedby={
                        errors.provider ? `${prefix}-provider-error` : undefined
                      }
                      className={`${inputBaseClass} ${errors.provider ? inputErrorClass : inputValidClass}`}
                    >
                      <option value="">Choose a provider…</option>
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
                        className="mt-1 text-xs font-medium text-amber-800"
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
                      <FieldBadge origin={origins.modelId} />
                    </label>
                    <select
                      id={`${prefix}-model`}
                      value={line.modelId}
                      disabled={!line.provider}
                      onChange={(e) =>
                        updateLine(index, { modelId: e.target.value as ModelId | "" })
                      }
                      aria-invalid={Boolean(errors.modelId)}
                      aria-describedby={errors.modelId ? `${prefix}-model-error` : undefined}
                      className={`${inputBaseClass} ${errors.modelId ? inputErrorClass : inputValidClass}`}
                    >
                      <option value="">
                        {suggestedModelId
                          ? `Confirm model (suggested: ${MODEL_PRICING[suggestedModelId].displayName})…`
                          : "Choose a model…"}
                      </option>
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
                        className="mt-1 text-xs font-medium text-amber-800"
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
                      <FieldBadge origin={origins.requestsPerMonth} />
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
                        className="mt-1 text-xs font-medium text-amber-800"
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
                      <FieldBadge origin={origins.inputTokensPerRequest} />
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
                        className="mt-1 text-xs font-medium text-amber-800"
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
                      <FieldBadge origin={origins.outputTokensPerRequest} />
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
                        className="mt-1 text-xs font-medium text-amber-800"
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
                      <FieldBadge origin={origins.taskType} />
                    </label>
                    <select
                      id={`${prefix}-task`}
                      value={line.taskType}
                      onChange={(e) =>
                        updateLine(index, { taskType: e.target.value as TaskType | "" })
                      }
                      aria-invalid={Boolean(errors.taskType)}
                      aria-describedby={errors.taskType ? `${prefix}-task-error` : undefined}
                      className={`${inputBaseClass} ${errors.taskType ? inputErrorClass : inputValidClass}`}
                    >
                      <option value="">Choose a task type…</option>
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
                        className="mt-1 text-xs font-medium text-amber-800"
                      >
                        {errors.taskType}
                      </p>
                    )}
                    {secondaryTasks.length > 0 && (
                      <p className="mt-1 text-xs text-zinc-600">
                        You also mentioned: {secondaryTasks.join(", ")}. Add a separate
                        line if these are separate workloads.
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
                      <FieldBadge origin={origins.qualityRequirement} />
                    </label>
                    <select
                      id={`${prefix}-quality`}
                      value={line.qualityRequirement}
                      onChange={(e) =>
                        updateLine(index, {
                          qualityRequirement: e.target.value as QualityRequirement | "",
                        })
                      }
                      aria-invalid={Boolean(errors.qualityRequirement)}
                      aria-describedby={
                        errors.qualityRequirement ? `${prefix}-quality-error` : undefined
                      }
                      className={`${inputBaseClass} ${errors.qualityRequirement ? inputErrorClass : inputValidClass}`}
                    >
                      <option value="">Choose quality requirement…</option>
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
                        className="mt-1 text-xs font-medium text-amber-800"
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
                      <FieldBadge origin={origins.repeatedPrefixPercent} />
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
                        className="mt-1 text-xs font-medium text-amber-800"
                      >
                        {errors.repeatedPrefixPercent}
                      </p>
                    ) : (
                      <p
                        id={`${prefix}-prefix-pct-help`}
                        className="mt-1 text-xs text-zinc-500"
                      >
                        {origins.repeatedPrefixPercent === "assumed_zero"
                          ? ASSUMED_ZERO_LABEL
                          : "System prompt or shared context (for caching)."}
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
                      <FieldBadge origin={origins.batchablePercent} />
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
                        className="mt-1 text-xs font-medium text-amber-800"
                      >
                        {errors.batchablePercent}
                      </p>
                    ) : (
                      <p
                        id={`${prefix}-batch-pct-help`}
                        className="mt-1 text-xs text-zinc-500"
                      >
                        {origins.batchablePercent === "assumed_zero"
                          ? ASSUMED_ZERO_LABEL
                          : "Share eligible for batch pricing."}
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
              : "Fill in the fields marked Needed before calculating."}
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
    </div>
  );
}
