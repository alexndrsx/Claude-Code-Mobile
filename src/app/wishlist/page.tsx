"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  CheckIcon,
  HeartIcon,
  PlusIcon,
  TrashIcon,
} from "@/components/ui/Icons";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { formatMoney, parseMoney } from "@/lib/currency";
import { activeWishlist } from "@/lib/store/selectors";
import { useVault } from "@/lib/store/vault";
import type { WishlistItem, WishlistPriority } from "@/lib/types";

const PRIORITY_ORDER: Record<WishlistPriority, number> = {
  grail: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const PRIORITY_STYLE: Record<WishlistPriority, string> = {
  grail: "bg-accent-soft text-accent",
  high: "bg-warning-soft text-warning",
  medium: "bg-surface-3 text-muted",
  low: "bg-surface-3 text-faint",
};

type WishSort = "priority" | "name" | "price" | "recent";

function WishForm({
  initial,
  onSave,
  onCancel,
}: {
  initial?: WishlistItem;
  onSave: (fields: {
    model_name: string;
    release_year: number | null;
    series_name: string | null;
    desired_variation: string | null;
    target_price: number | null;
    priority: WishlistPriority;
    notes: string | null;
  }) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial?.model_name ?? "");
  const [year, setYear] = useState(initial?.release_year?.toString() ?? "");
  const [series, setSeries] = useState(initial?.series_name ?? "");
  const [variation, setVariation] = useState(initial?.desired_variation ?? "");
  const [target, setTarget] = useState(
    initial?.target_price?.toString() ?? "",
  );
  const [priority, setPriority] = useState<WishlistPriority>(
    initial?.priority ?? "medium",
  );
  const [notes, setNotes] = useState(initial?.notes ?? "");

  const inputCls =
    "h-12 w-full rounded-xl border border-border-base bg-surface-2 px-3.5 placeholder:text-faint focus:border-accent focus:outline-none";

  return (
    <form
      className="space-y-3 pb-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        onSave({
          model_name: name.trim(),
          release_year: year ? Number.parseInt(year, 10) || null : null,
          series_name: series.trim() || null,
          desired_variation: variation.trim() || null,
          target_price: target ? parseMoney(target) : null,
          priority,
          notes: notes.trim() || null,
        });
      }}
    >
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-muted">
          Model name <span className="text-accent">*</span>
        </span>
        <input
          className={inputCls}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nissan Skyline GT-R (R33)"
          required
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">
            Year
          </span>
          <input
            className={inputCls}
            value={year}
            onChange={(e) => setYear(e.target.value)}
            inputMode="numeric"
            placeholder="2025"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">
            Target price
          </span>
          <input
            className={inputCls}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            inputMode="decimal"
            placeholder="10.00"
          />
        </label>
      </div>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-muted">
          Series
        </span>
        <input
          className={inputCls}
          value={series}
          onChange={(e) => setSeries(e.target.value)}
          placeholder="HW Turbo"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-muted">
          Desired colour / variation
        </span>
        <input
          className={inputCls}
          value={variation}
          onChange={(e) => setVariation(e.target.value)}
          placeholder="Midnight Purple"
        />
      </label>
      <div>
        <span className="mb-1.5 block text-xs font-medium text-muted">
          Priority
        </span>
        <div className="flex gap-2" role="group" aria-label="Priority">
          {(["low", "medium", "high", "grail"] as const).map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={priority === p}
              onClick={() => setPriority(p)}
              className={`h-11 flex-1 rounded-xl border text-xs font-bold uppercase ${
                priority === p
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-border-base bg-surface-2 text-muted"
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-muted">
          Notes
        </span>
        <textarea
          className="w-full rounded-xl border border-border-base bg-surface-2 px-3.5 py-2.5 placeholder:text-faint focus:border-accent focus:outline-none"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>
      <div className="flex gap-3 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="h-12 flex-1 rounded-xl border border-border-strong bg-surface font-medium"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={!name.trim()}
          className="h-12 flex-1 rounded-xl bg-accent font-semibold text-white disabled:opacity-50"
        >
          Save
        </button>
      </div>
    </form>
  );
}

function AcquireSheet({
  wish,
  onClose,
}: {
  wish: WishlistItem;
  onClose: () => void;
}) {
  const store = useVault();
  const router = useRouter();
  const { toast } = useToast();
  const [price, setPrice] = useState("");
  const [where, setWhere] = useState("");
  const [cardedOrLoose, setCardedOrLoose] = useState<"carded" | "loose">(
    "carded",
  );

  const inputCls =
    "h-12 w-full rounded-xl border border-border-base bg-surface-2 px-3.5 placeholder:text-faint focus:border-accent focus:outline-none";

  return (
    <Sheet open onClose={onClose} title={`Got it! ${wish.model_name}`}>
      <div className="space-y-3 pb-4">
        <div className="flex gap-2" role="group" aria-label="Carded or loose">
          {(["carded", "loose"] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              aria-pressed={cardedOrLoose === opt}
              onClick={() => setCardedOrLoose(opt)}
              className={`h-12 flex-1 rounded-xl border text-sm font-bold uppercase tracking-wide ${
                cardedOrLoose === opt
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-border-base bg-surface-2 text-muted"
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted">
              Paid (AUD)
            </span>
            <input
              className={inputCls}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              inputMode="decimal"
              placeholder="4.00"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted">
              Store
            </span>
            <input
              className={inputCls}
              value={where}
              onChange={(e) => setWhere(e.target.value)}
              placeholder="Kmart"
            />
          </label>
        </div>
        <button
          type="button"
          onClick={() => {
            const vehicle = store.markAcquired(wish.id, {
              purchase_price: price ? parseMoney(price) : null,
              purchase_location: where.trim() || null,
              carded_or_loose: cardedOrLoose,
            });
            toast("Moved to your collection 🎉");
            onClose();
            if (vehicle) router.push(`/car/${vehicle.id}`);
          }}
          className="h-14 w-full rounded-2xl bg-accent display-title text-xl text-white shadow-md shadow-black/30"
        >
          Mark as acquired
        </button>
      </div>
    </Sheet>
  );
}

export default function WishlistPage() {
  const store = useVault();
  const data = useVault((s) => s.data);
  const hydrated = useVault((s) => s.hydrated);
  const { toast } = useToast();
  const [sort, setSort] = useState<WishSort>("priority");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<WishlistItem | null>(null);
  const [acquiring, setAcquiring] = useState<WishlistItem | null>(null);
  const [deleting, setDeleting] = useState<WishlistItem | null>(null);

  const wishes = useMemo(() => {
    const list = [...activeWishlist(data)];
    switch (sort) {
      case "priority":
        return list.sort(
          (a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority],
        );
      case "name":
        return list.sort((a, b) => a.model_name.localeCompare(b.model_name));
      case "price":
        return list.sort(
          (a, b) => (a.target_price ?? Infinity) - (b.target_price ?? Infinity),
        );
      case "recent":
        return list.sort((a, b) => b.created_at.localeCompare(a.created_at));
    }
  }, [data, sort]);

  return (
    <div>
      <PageHeader
        title="Wishlist"
        action={
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex h-10 items-center gap-1 rounded-xl bg-accent px-3.5 text-sm font-semibold text-white"
          >
            <PlusIcon size={16} />
            Add
          </button>
        }
      />
      <div className="px-4 pt-3">
        {hydrated && wishes.length === 0 ? (
          <EmptyState
            icon={<HeartIcon size={28} />}
            title="Nothing you're hunting for yet"
            message="Keep track of the cars you want and their target prices."
            actionLabel="Add wishlist car"
            onAction={() => setAdding(true)}
          />
        ) : (
          <>
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs text-faint">
                {wishes.length} car{wishes.length === 1 ? "" : "s"}
              </p>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as WishSort)}
                aria-label="Sort wishlist"
                className="h-9 rounded-lg border border-border-base bg-surface px-2 text-xs font-medium"
              >
                <option value="priority">By priority</option>
                <option value="name">By name</option>
                <option value="price">By target price</option>
                <option value="recent">Recently added</option>
              </select>
            </div>
            <div className="space-y-2.5 pb-6">
              {wishes.map((w) => (
                <div
                  key={w.id}
                  className="rounded-2xl border border-border-base bg-surface p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      onClick={() => setEditing(w)}
                    >
                      <p className="font-semibold leading-tight">
                        {w.model_name}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-muted">
                        {[
                          w.release_year,
                          w.series_name,
                          w.desired_variation,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "No details"}
                      </p>
                      {w.notes && (
                        <p className="mt-1 truncate text-xs text-faint">
                          {w.notes}
                        </p>
                      )}
                    </button>
                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${PRIORITY_STYLE[w.priority]}`}
                    >
                      {w.priority}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-sm text-muted">
                      {w.target_price !== null
                        ? `Target ${formatMoney(w.target_price)}`
                        : ""}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Delete ${w.model_name} from wishlist`}
                        onClick={() => setDeleting(w)}
                        className="flex h-10 w-10 items-center justify-center rounded-xl text-faint active:text-danger"
                      >
                        <TrashIcon size={17} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setAcquiring(w)}
                        className="flex h-10 items-center gap-1.5 rounded-xl bg-success-soft px-3.5 text-sm font-bold text-success"
                      >
                        <CheckIcon size={15} />
                        Got it
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <Sheet
        open={adding}
        onClose={() => setAdding(false)}
        title="Add wishlist car"
      >
        <WishForm
          onCancel={() => setAdding(false)}
          onSave={(fields) => {
            store.addWishlistItem(fields);
            setAdding(false);
            toast("Added to wishlist");
          }}
        />
      </Sheet>

      {editing && (
        <Sheet open onClose={() => setEditing(null)} title="Edit wishlist car">
          <WishForm
            initial={editing}
            onCancel={() => setEditing(null)}
            onSave={(fields) => {
              store.updateWishlistItem(editing.id, fields);
              setEditing(null);
              toast("Wishlist updated");
            }}
          />
        </Sheet>
      )}

      {acquiring && (
        <AcquireSheet wish={acquiring} onClose={() => setAcquiring(null)} />
      )}

      <ConfirmDialog
        open={deleting !== null}
        title="Remove from wishlist?"
        message={deleting ? `"${deleting.model_name}" will be removed.` : ""}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) {
            store.deleteWishlistItem(deleting.id);
            toast("Removed from wishlist");
          }
          setDeleting(null);
        }}
      />
    </div>
  );
}
