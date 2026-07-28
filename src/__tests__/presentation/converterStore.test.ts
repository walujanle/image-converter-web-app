import type { BatchItem, ConversionStatus, SourceFile } from "@core/types";
import {
  isCancellable,
  isResettable,
  isStartable,
  useConverterStore,
} from "@presentation/store/converterStore";
import { beforeEach, describe, expect, it } from "vitest";

function makeSource(id: string): SourceFile {
  return {
    id,
    file: new File([new Uint8Array(8)], `${id}.jpg`, { type: "image/jpeg" }),
    sizeBytes: 8,
    mimeType: "image/jpeg",
    name: `${id}.jpg`,
  };
}

function makeItem(id: string, status: ConversionStatus): BatchItem {
  const base: BatchItem = {
    source: makeSource(id),
    status,
    progress: status === "done" ? 1 : 0,
    originalWidth: 800,
    originalHeight: 600,
  };
  if (status === "done") {
    return {
      ...base,
      artifact: {
        blob: new Blob([new Uint8Array(4)]),
        outputName: `${id}.webp`,
        outputFormat: "webp",
        originalBytes: 8,
        outputBytes: 4,
        width: 800,
        height: 600,
        durationMs: 12,
      },
    };
  }
  if (status === "failed") {
    return { ...base, error: "boom" };
  }
  return base;
}

function seed(items: BatchItem[], mode: "simple" | "advanced" = "simple") {
  useConverterStore.setState({
    mode,
    simpleItems: mode === "simple" ? items : [],
    advancedItems: mode === "advanced" ? items : [],
  });
}

function currentItems(mode: "simple" | "advanced" = "simple"): BatchItem[] {
  const state = useConverterStore.getState();
  return mode === "simple" ? state.simpleItems : state.advancedItems;
}

beforeEach(() => {
  useConverterStore.setState({
    mode: "simple",
    simpleItems: [],
    advancedItems: [],
  });
});

describe("isResettable", () => {
  it("covers the states Start will not pick up", () => {
    expect(isResettable(makeItem("a", "done"))).toBe(true);
    expect(isResettable(makeItem("a", "cancelled"))).toBe(true);
  });

  it("leaves the states Start already handles alone", () => {
    expect(isResettable(makeItem("a", "pending"))).toBe(false);
    expect(isResettable(makeItem("a", "failed"))).toBe(false);
    expect(isResettable(makeItem("a", "processing"))).toBe(false);
  });
});

describe("isStartable", () => {
  it("covers the states Start converts or retries", () => {
    expect(isStartable(makeItem("a", "pending"))).toBe(true);
    expect(isStartable(makeItem("a", "failed"))).toBe(true);
  });

  it("leaves terminal and in-flight states alone", () => {
    expect(isStartable(makeItem("a", "done"))).toBe(false);
    expect(isStartable(makeItem("a", "cancelled"))).toBe(false);
    expect(isStartable(makeItem("a", "processing"))).toBe(false);
  });
});

/**
 * The three predicates encode one state machine, so their overlaps are part of the
 * contract rather than an accident. If a status ever satisfies both `isStartable` and
 * `isCancellable`, a cancel and a start would disagree about who owns the item.
 */
describe("queue state machine", () => {
  const ALL: ConversionStatus[] = [
    "pending",
    "processing",
    "done",
    "failed",
    "cancelled",
  ];

  it("gives every status a way forward", () => {
    for (const status of ALL) {
      const item = makeItem("a", status);
      const covered =
        isStartable(item) || isCancellable(item) || isResettable(item);
      expect(covered).toBe(true);
    }
  });

  it("keeps recovery disjoint from starting, so no item can be both", () => {
    for (const status of ALL) {
      const item = makeItem("a", status);
      expect(isResettable(item) && isStartable(item)).toBe(false);
    }
  });

  it("keeps recovery disjoint from cancelling, so a cancel cannot hit a terminal item", () => {
    for (const status of ALL) {
      const item = makeItem("a", status);
      expect(isResettable(item) && isCancellable(item)).toBe(false);
    }
  });

  /**
   * `pending` overlapping is the one intended overlap: Start reads it when no batch is
   * running, Cancel reads it only for ids inside the batch in flight.
   */
  it("lets a queued item be both startable and cancellable", () => {
    const queued = makeItem("a", "pending");
    expect(isStartable(queued)).toBe(true);
    expect(isCancellable(queued)).toBe(true);
  });
});

describe("isCancellable", () => {
  it("covers the states with work still outstanding", () => {
    expect(isCancellable(makeItem("a", "pending"))).toBe(true);
    expect(isCancellable(makeItem("a", "processing"))).toBe(true);
  });

  /**
   * The regression this exists for: a cancel used to mark every item captured at batch
   * start, so images that finished mid-batch were flipped to `cancelled` and their
   * artifacts became unreachable.
   */
  it("never re-marks a finished conversion, so cancelling cannot strand an artifact", () => {
    const done = makeItem("a", "done");
    expect(done.artifact).toBeDefined();
    expect(isCancellable(done)).toBe(false);
  });

  it("leaves a failure alone so its error and Start retry survive a cancel", () => {
    expect(isCancellable(makeItem("a", "failed"))).toBe(false);
  });

  it("is idempotent for an already cancelled item", () => {
    expect(isCancellable(makeItem("a", "cancelled"))).toBe(false);
  });
});

describe("resetItem", () => {
  it("returns a done item to pending so it can be converted again", () => {
    seed([makeItem("a", "done")]);
    useConverterStore.getState().resetItem("a");
    const item = currentItems()[0];
    expect(item.status).toBe("pending");
    expect(item.progress).toBe(0);
  });

  it("drops the artifact so the re-conversion reclaims its output name", () => {
    seed([makeItem("a", "done")]);
    useConverterStore.getState().resetItem("a");
    expect(currentItems()[0].artifact).toBeUndefined();
  });

  it("keeps the decoded dimensions, which the reset does not invalidate", () => {
    seed([makeItem("a", "done")]);
    useConverterStore.getState().resetItem("a");
    const item = currentItems()[0];
    expect(item.originalWidth).toBe(800);
    expect(item.originalHeight).toBe(600);
  });

  it("keeps the same source file rather than requiring a re-add", () => {
    seed([makeItem("a", "done")]);
    const before = currentItems()[0].source.file;
    useConverterStore.getState().resetItem("a");
    expect(currentItems()[0].source.file).toBe(before);
  });

  it("recovers a cancelled item, which Start would otherwise skip forever", () => {
    seed([makeItem("a", "cancelled")]);
    useConverterStore.getState().resetItem("a");
    expect(currentItems()[0].status).toBe("pending");
  });

  it("refuses to disturb an in-flight conversion", () => {
    seed([makeItem("a", "processing")]);
    useConverterStore.getState().resetItem("a");
    expect(currentItems()[0].status).toBe("processing");
  });

  it("leaves the other items untouched", () => {
    seed([makeItem("a", "done"), makeItem("b", "done")]);
    useConverterStore.getState().resetItem("a");
    expect(currentItems()[1].status).toBe("done");
    expect(currentItems()[1].artifact).toBeDefined();
  });

  it("ignores an unknown id", () => {
    seed([makeItem("a", "done")]);
    const before = currentItems();
    useConverterStore.getState().resetItem("missing");
    expect(currentItems()).toBe(before);
  });

  it("acts on the advanced queue when advanced mode is active", () => {
    seed([makeItem("a", "done")], "advanced");
    useConverterStore.getState().resetItem("a");
    expect(currentItems("advanced")[0].status).toBe("pending");
  });
});

describe("resetFinishedItems", () => {
  it("resets every done and cancelled item at once", () => {
    seed([
      makeItem("a", "done"),
      makeItem("b", "cancelled"),
      makeItem("c", "done"),
    ]);
    useConverterStore.getState().resetFinishedItems();
    expect(currentItems().map((i) => i.status)).toEqual([
      "pending",
      "pending",
      "pending",
    ]);
  });

  it("preserves pending and failed items, which Start already retries", () => {
    seed([
      makeItem("a", "done"),
      makeItem("b", "pending"),
      makeItem("c", "failed"),
    ]);
    useConverterStore.getState().resetFinishedItems();
    const statuses = currentItems().map((i) => i.status);
    expect(statuses).toEqual(["pending", "pending", "failed"]);
    expect(currentItems()[2].error).toBe("boom");
  });

  it("does not replace the array when there is nothing to reset", () => {
    seed([makeItem("a", "pending")]);
    const before = currentItems();
    useConverterStore.getState().resetFinishedItems();
    expect(currentItems()).toBe(before);
  });
});
