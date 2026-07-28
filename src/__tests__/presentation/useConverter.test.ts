import { type ActiveBatch, isActiveWrite } from "@presentation/hooks/useConverter";
import { describe, expect, it } from "vitest";

function batch(token: number, ids: string[]): ActiveBatch {
  return { token, ids: new Set(ids) };
}

/**
 * The guard every async conversion callback passes through before it touches store
 * state. Each case here is a way a result can arrive after the run that asked for it
 * stopped being the current one.
 */
describe("isActiveWrite", () => {
  it("allows a write from the run that is still active", () => {
    expect(isActiveWrite(batch(1, ["a", "b"]), 1, "a")).toBe(true);
  });

  it("drops every write once the batch has ended", () => {
    expect(isActiveWrite(null, 1, "a")).toBe(false);
  });

  it("drops a write carrying a superseded run token", () => {
    // The user started a second batch; the first one's workers are still finishing.
    expect(isActiveWrite(batch(2, ["a"]), 1, "a")).toBe(false);
  });

  it("drops a write for an item that was not part of the run", () => {
    // The item was added to the queue after the batch snapshot was taken.
    expect(isActiveWrite(batch(1, ["a"]), 1, "late-arrival")).toBe(false);
  });

  it("drops a write whose token is ahead of the active batch", () => {
    expect(isActiveWrite(batch(1, ["a"]), 2, "a")).toBe(false);
  });

  it("treats token 0 as a real token rather than an absent one", () => {
    expect(isActiveWrite(batch(0, ["a"]), 0, "a")).toBe(true);
  });

  it("rejects every id once the active set is empty", () => {
    expect(isActiveWrite(batch(1, []), 1, "a")).toBe(false);
  });
});
