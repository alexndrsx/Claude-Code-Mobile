import type { TableName } from "../types";

/**
 * The outbox is a durable queue of local mutations awaiting sync to Supabase.
 * Every write goes to local state immediately (optimistic, offline-safe) and
 * an op is appended here; the sync engine replays ops in order when online.
 */

export type OutboxOp =
  | {
      id: string;
      kind: "upsert";
      table: TableName;
      rowId: string;
      ts: string;
    }
  | {
      id: string;
      kind: "delete";
      table: TableName;
      rowId: string;
      ts: string;
    }
  | {
      id: string;
      kind: "upload_image";
      imageId: string;
      ts: string;
    };

/** Collapse redundant ops: multiple upserts of one row keep only the last. */
export function compactOutbox(ops: OutboxOp[]): OutboxOp[] {
  const result: OutboxOp[] = [];
  const seenUpsert = new Set<string>();
  const deleted = new Set<string>();
  for (let i = ops.length - 1; i >= 0; i--) {
    const op = ops[i];
    if (op.kind === "upsert") {
      const key = `${op.table}:${op.rowId}`;
      if (seenUpsert.has(key) || deleted.has(key)) continue;
      seenUpsert.add(key);
      result.push(op);
    } else if (op.kind === "delete") {
      const key = `${op.table}:${op.rowId}`;
      if (deleted.has(key)) continue;
      deleted.add(key);
      result.push(op);
    } else {
      result.push(op);
    }
  }
  return result.reverse();
}
