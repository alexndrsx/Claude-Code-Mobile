import { describe, expect, it } from "vitest";
import { compactOutbox, type OutboxOp } from "../sync/outbox";

const upsert = (id: string, rowId: string): OutboxOp => ({
  id,
  kind: "upsert",
  table: "vehicles",
  rowId,
  ts: new Date().toISOString(),
});

const del = (id: string, rowId: string): OutboxOp => ({
  id,
  kind: "delete",
  table: "vehicles",
  rowId,
  ts: new Date().toISOString(),
});

describe("compactOutbox", () => {
  it("keeps only the last upsert per row", () => {
    const ops = compactOutbox([upsert("1", "a"), upsert("2", "a"), upsert("3", "b")]);
    expect(ops).toHaveLength(2);
    expect(ops.find((o) => o.kind === "upsert" && o.rowId === "a")?.id).toBe("2");
  });

  it("drops upserts superseded by a delete", () => {
    const ops = compactOutbox([upsert("1", "a"), del("2", "a")]);
    expect(ops).toHaveLength(1);
    expect(ops[0].kind).toBe("delete");
  });

  it("preserves order of surviving ops", () => {
    const ops = compactOutbox([upsert("1", "a"), upsert("2", "b"), upsert("3", "a")]);
    expect(ops.map((o) => o.id)).toEqual(["2", "3"]);
  });

  it("keeps image uploads", () => {
    const upload: OutboxOp = {
      id: "u1",
      kind: "upload_image",
      imageId: "img",
      ts: new Date().toISOString(),
    };
    expect(compactOutbox([upload])).toHaveLength(1);
  });
});
