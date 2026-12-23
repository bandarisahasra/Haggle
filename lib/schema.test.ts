import { describe, expect, it } from "vitest";
import {
  MAX_INPUT_TOKENS_PER_REQUEST,
  MAX_OUTPUT_TOKENS_PER_REQUEST,
  MAX_REQUESTS_PER_MONTH,
  MAX_WORKLOAD_LINES,
  WORKLOAD_STORAGE_KEY,
  clearWorkloadLines,
  createDefaultWorkloadLine,
  getModelsForProvider,
  loadWorkloadLines,
  parseStoredWorkloadLines,
  saveWorkloadLines,
  toEngineWorkloadLine,
  workloadFormSchema,
  workloadLineSchema,
  type StorageLike,
  type WorkloadLine,
} from "./schema";

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function validLine(overrides: Partial<WorkloadLine> = {}): WorkloadLine {
  return {
    ...createDefaultWorkloadLine("line-1"),
    label: "Support chatbot",
    ...overrides,
  };
}

describe("workload Zod schema (lib/schema.ts)", () => {
  it("accepts a valid workload line and converts percentages to engine shares", () => {
    const result = workloadLineSchema.safeParse(
      validLine({
        repeatedPrefixPercent: 35,
        batchablePercent: 60,
      })
    );
    expect(result.success).toBe(true);
    if (!result.success) return;

    const engineLine = toEngineWorkloadLine(result.data);
    expect(engineLine.repeatedPrefixShare).toBeCloseTo(0.35, 10);
    expect(engineLine.batchableShare).toBeCloseTo(0.6, 10);
    expect(engineLine.modelId).toBe("claude-opus-5-6");
    expect(engineLine.label).toBe("Support chatbot");
  });

  it("rejects negative numbers, decimals for counts, and NaN/Infinity", () => {
    expect(
      workloadLineSchema.safeParse(validLine({ requestsPerMonth: -1 })).success
    ).toBe(false);
    expect(
      workloadLineSchema.safeParse(validLine({ inputTokensPerRequest: -10 })).success
    ).toBe(false);
    expect(
      workloadLineSchema.safeParse(validLine({ outputTokensPerRequest: -5 })).success
    ).toBe(false);
    expect(
      workloadLineSchema.safeParse(validLine({ requestsPerMonth: 100.5 })).success
    ).toBe(false);
    expect(
      workloadLineSchema.safeParse(validLine({ inputTokensPerRequest: Number.NaN })).success
    ).toBe(false);
    expect(
      workloadLineSchema.safeParse(
        validLine({ outputTokensPerRequest: Number.POSITIVE_INFINITY })
      ).success
    ).toBe(false);
  });

  it("enforces sensible maximums on requests, tokens, and line count", () => {
    expect(
      workloadLineSchema.safeParse(
        validLine({ requestsPerMonth: MAX_REQUESTS_PER_MONTH + 1 })
      ).success
    ).toBe(false);
    expect(
      workloadLineSchema.safeParse(
        validLine({ inputTokensPerRequest: MAX_INPUT_TOKENS_PER_REQUEST + 1 })
      ).success
    ).toBe(false);
    expect(
      workloadLineSchema.safeParse(
        validLine({ outputTokensPerRequest: MAX_OUTPUT_TOKENS_PER_REQUEST + 1 })
      ).success
    ).toBe(false);

    expect(workloadFormSchema.safeParse({ lines: [] }).success).toBe(false);

    const tooManyLines = Array.from({ length: MAX_WORKLOAD_LINES + 1 }, (_, i) =>
      validLine({ id: `line-${i}` })
    );
    expect(workloadFormSchema.safeParse({ lines: tooManyLines }).success).toBe(false);
  });

  it("enforces percentage bounds (0 to 100)", () => {
    expect(
      workloadLineSchema.safeParse(
        validLine({ repeatedPrefixPercent: 0, batchablePercent: 100 })
      ).success
    ).toBe(true);
    expect(
      workloadLineSchema.safeParse(validLine({ repeatedPrefixPercent: -0.1 })).success
    ).toBe(false);
    expect(
      workloadLineSchema.safeParse(validLine({ repeatedPrefixPercent: 100.1 })).success
    ).toBe(false);
    expect(
      workloadLineSchema.safeParse(validLine({ batchablePercent: -1 })).success
    ).toBe(false);
    expect(
      workloadLineSchema.safeParse(validLine({ batchablePercent: 150 })).success
    ).toBe(false);
  });

  it("rejects mismatched provider and model combinations", () => {
    const mismatched = workloadLineSchema.safeParse(
      validLine({
        provider: "openai",
        modelId: "claude-opus-5-6",
      })
    );
    expect(mismatched.success).toBe(false);
    if (!mismatched.success) {
      expect(mismatched.error.issues.some((issue) => issue.path[0] === "modelId")).toBe(
        true
      );
    }

    const googleModels = getModelsForProvider("google");
    expect(googleModels.every((m) => m.provider === "google")).toBe(true);
    expect(googleModels.length).toBeGreaterThanOrEqual(3);
  });

  it("safely handles empty, corrupted, or invalid localStorage payloads", () => {
    expect(parseStoredWorkloadLines(null)).toBeNull();
    expect(parseStoredWorkloadLines("")).toBeNull();
    expect(parseStoredWorkloadLines("{not-json")).toBeNull();
    expect(parseStoredWorkloadLines(JSON.stringify({ wrong: true }))).toBeNull();
    expect(parseStoredWorkloadLines(JSON.stringify([]))).toBeNull();
    expect(
      parseStoredWorkloadLines(
        JSON.stringify([validLine({ repeatedPrefixPercent: 250 })])
      )
    ).toBeNull();

    const stored = JSON.stringify([validLine({ id: "saved-1", requestsPerMonth: 12_000 })]);
    const parsed = parseStoredWorkloadLines(stored);
    expect(parsed).not.toBeNull();
    expect(parsed?.[0].id).toBe("saved-1");
    expect(parsed?.[0].requestsPerMonth).toBe(12_000);
  });

  it("saves, loads, partially recovers, and clears workload lines via storage helpers", () => {
    const storage = createMemoryStorage();

    // Empty storage
    expect(loadWorkloadLines(storage)).toEqual({
      lines: null,
      droppedCount: 0,
      status: "empty",
    });

    // Save and reload valid lines (same key & shape)
    const lines = [
      validLine({ id: "line-1", label: "Chat", requestsPerMonth: 50_000 }),
      validLine({
        id: "line-2",
        label: "Batch tagging",
        provider: "openai",
        modelId: "gpt-6-luna",
        batchablePercent: 100,
      }),
    ];
    expect(saveWorkloadLines(storage, lines)).toBe(true);
    expect(storage.getItem(WORKLOAD_STORAGE_KEY)).not.toBeNull();
    const loaded = loadWorkloadLines(storage);
    expect(loaded.status).toBe("ok");
    expect(loaded.droppedCount).toBe(0);
    expect(loaded.lines).toEqual(lines);

    // Corrupted JSON
    storage.setItem(WORKLOAD_STORAGE_KEY, "{broken-json");
    expect(loadWorkloadLines(storage)).toEqual({
      lines: null,
      droppedCount: 0,
      status: "corrupted",
    });

    // Mixed valid + invalid lines: keeps valid ones and reports droppedCount
    storage.setItem(
      WORKLOAD_STORAGE_KEY,
      JSON.stringify([
        validLine({ id: "keep-1", requestsPerMonth: 10_000 }),
        { id: "drop-1", provider: "openai", modelId: "removed-model" },
        validLine({ id: "keep-2", requestsPerMonth: 20_000 }),
        validLine({ id: "drop-2", batchablePercent: 150 }),
      ])
    );
    const partial = loadWorkloadLines(storage);
    expect(partial.status).toBe("partial");
    expect(partial.droppedCount).toBe(2);
    expect(partial.lines?.map((l) => l.id)).toEqual(["keep-1", "keep-2"]);

    // All invalid lines
    storage.setItem(
      WORKLOAD_STORAGE_KEY,
      JSON.stringify([validLine({ repeatedPrefixPercent: -10 })])
    );
    expect(loadWorkloadLines(storage)).toEqual({
      lines: null,
      droppedCount: 1,
      status: "invalid",
    });

    // Clear storage
    expect(clearWorkloadLines(storage)).toBe(true);
    expect(loadWorkloadLines(storage).status).toBe("empty");

    // Throwing storage (privacy mode / denied) fails silently without console noise
    const throwingStorage: StorageLike = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {
        throw new Error("SecurityError");
      },
    };
    expect(loadWorkloadLines(throwingStorage).status).toBe("unavailable");
    expect(saveWorkloadLines(throwingStorage, lines)).toBe(false);
    expect(clearWorkloadLines(throwingStorage)).toBe(false);
  });
});
