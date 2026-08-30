"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { ImageManager } from "@/components/ImageManager";
import { CarBadges } from "@/components/CarBadge";
import { PageHeader } from "@/components/PageHeader";
import { PriceHistoryChart } from "@/components/PriceHistoryChart";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  CarIcon,
  EditIcon,
  HeartIcon,
  PlusIcon,
  TrashIcon,
} from "@/components/ui/Icons";
import { useToast } from "@/components/ui/Toast";
import {
  formatMoney,
  formatMoneyChange,
  formatPercent,
  parseMoney,
  percentChange,
} from "@/lib/currency";
import { ownershipFor, valuationsFor } from "@/lib/store/selectors";
import { useVault } from "@/lib/store/vault";
import type { CollectionItem } from "@/lib/types";

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <span className="shrink-0 text-sm text-muted">{label}</span>
      <span className="text-right text-sm font-medium">{value}</span>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border-base bg-surface px-4 py-3">
      <h2 className="mb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">
        {title}
      </h2>
      {children}
    </section>
  );
}

function CopyRow({
  item,
  index,
  onDelete,
}: {
  item: CollectionItem;
  index: number;
  onDelete: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <p className="text-sm font-medium">
          Copy {index + 1} —{" "}
          <span className="uppercase">{item.carded_or_loose}</span>
          {item.card_condition ? ` (${item.card_condition})` : ""}
        </p>
        <p className="truncate text-xs text-muted">
          {[
            item.purchase_price !== null
              ? `Paid ${formatMoney(item.purchase_price)}`
              : null,
            item.purchase_location,
            item.storage_location,
            item.notes,
          ]
            .filter(Boolean)
            .join(" · ") || "No details"}
        </p>
      </div>
      <button
        type="button"
        aria-label={`Delete copy ${index + 1}`}
        onClick={onDelete}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-faint active:text-danger"
      >
        <TrashIcon size={16} />
      </button>
    </div>
  );
}

export default function CarDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const data = useVault((s) => s.data);
  const hydrated = useVault((s) => s.hydrated);
  const store = useVault();

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmDeleteCopy, setConfirmDeleteCopy] = useState<string | null>(
    null,
  );
  const [valueInput, setValueInput] = useState("");

  const vehicle = data.vehicles.find((v) => v.id === id && !v.deleted_at);

  if (!hydrated) return null;
  if (!vehicle) {
    return (
      <div>
        <PageHeader title="Car" back />
        <EmptyState
          icon={<CarIcon size={30} />}
          title="Car not found"
          message="It may have been deleted."
          actionLabel="Back to collection"
          actionHref="/collection"
        />
      </div>
    );
  }

  const own = ownershipFor(data, vehicle);
  const history = valuationsFor(data, vehicle.id);
  const latest = own.latestValue;
  const previous = own.previousValue;
  const paidPerCar =
    own.quantity > 0 ? own.totalPaid / own.quantity : null;
  const gain =
    latest !== null && paidPerCar !== null && own.totalPaid > 0
      ? latest - paidPerCar
      : null;

  function submitValuation(e: React.FormEvent) {
    e.preventDefault();
    const value = parseMoney(valueInput);
    if (value === null || !vehicle) return;
    store.setValuation(vehicle.id, value);
    setValueInput("");
    toast(`Value updated to ${formatMoney(value)}`);
  }

  return (
    <div>
      <PageHeader title={vehicle.model_name} back />
      <div className="space-y-4 px-4 pb-8 pt-4">
        <ImageManager vehicleId={vehicle.id} />

        <div>
          <h1 className="display-title text-[1.8rem] leading-[1.05]">
            {vehicle.model_name}
          </h1>
          {vehicle.manufacturer && (
            <p className="mt-0.5 text-sm text-muted">{vehicle.manufacturer}</p>
          )}
          <div className="mt-2">
            <CarBadges vehicle={vehicle} />
          </div>
        </div>

        <Section title="Hot Wheels details">
          <div className="divide-y divide-border-base">
            <Row label="Year" value={vehicle.release_year} />
            <Row label="Series" value={vehicle.series_name} />
            <Row label="Collector #" value={vehicle.collector_number} />
            <Row label="Series #" value={vehicle.series_number} />
            <Row label="Mainline #" value={vehicle.mainline_number} />
            <Row label="Colour" value={vehicle.colour} />
            <Row label="Casting" value={vehicle.casting_name} />
            <Row label="Wheels" value={vehicle.wheel_type} />
            <Row label="Base" value={vehicle.base_variation} />
            <Row label="Country" value={vehicle.country} />
            <Row label="Category" value={vehicle.category} />
          </div>
        </Section>

        <Section title="My collection">
          {own.quantity === 0 ? (
            <p className="py-2 text-sm text-muted">
              You don&apos;t own a copy of this release.
            </p>
          ) : (
            <>
              <div className="divide-y divide-border-base">
                <Row
                  label="Quantity"
                  value={`${own.quantity} (${own.cardedCount} carded, ${own.looseCount} loose)`}
                />
              </div>
              <div className="mt-1 divide-y divide-border-base border-t border-border-base">
                {own.items.map((item, i) => (
                  <CopyRow
                    key={item.id}
                    item={item}
                    index={i}
                    onDelete={() => setConfirmDeleteCopy(item.id)}
                  />
                ))}
              </div>
            </>
          )}
          <button
            type="button"
            onClick={() => router.push(`/add?vehicle=${vehicle.id}`)}
            className="mt-2 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-border-strong bg-surface-2 text-sm font-semibold"
          >
            <PlusIcon size={16} />
            Add duplicate
          </button>
        </Section>

        <Section title="Financial">
          <div className="divide-y divide-border-base">
            <Row
              label="Paid"
              value={
                own.totalPaid > 0
                  ? own.quantity > 1
                    ? `${formatMoney(own.totalPaid)} total`
                    : formatMoney(own.totalPaid)
                  : null
              }
            />
            <Row
              label="Estimated value"
              value={latest !== null ? formatMoney(latest) : null}
            />
            {gain !== null && (
              <Row
                label={gain >= 0 ? "Gain" : "Loss"}
                value={
                  <span className={gain >= 0 ? "text-success" : "text-danger"}>
                    {formatMoneyChange(gain)} (
                    {formatPercent(percentChange(paidPerCar, latest))})
                  </span>
                }
              />
            )}
            {previous !== null && latest !== null && previous !== latest && (
              <Row
                label="Since last valuation"
                value={
                  <span
                    className={
                      latest >= previous ? "text-success" : "text-danger"
                    }
                  >
                    {formatMoneyChange(latest - previous)} (
                    {formatPercent(percentChange(previous, latest))})
                  </span>
                }
              />
            )}
          </div>

          {history.length >= 2 && (
            <div className="mt-2">
              <PriceHistoryChart
                valuations={history}
                purchasePrice={paidPerCar}
              />
            </div>
          )}

          <form onSubmit={submitValuation} className="mt-3 flex gap-2">
            <input
              type="text"
              inputMode="decimal"
              value={valueInput}
              onChange={(e) => setValueInput(e.target.value)}
              placeholder="New value (AUD)"
              aria-label="New estimated value in AUD"
              className="h-12 flex-1 rounded-xl border border-border-base bg-surface-2 px-3.5 placeholder:text-faint focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              disabled={parseMoney(valueInput) === null}
              className="h-12 rounded-xl bg-accent px-4 font-semibold text-white disabled:opacity-50"
            >
              Update
            </button>
          </form>
        </Section>

        {vehicle.notes && (
          <Section title="Notes">
            <p className="whitespace-pre-wrap py-1 text-sm leading-relaxed">
              {vehicle.notes}
            </p>
          </Section>
        )}

        <div className="grid grid-cols-2 gap-3 pt-1">
          <Link
            href={`/car/${vehicle.id}/edit`}
            className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-border-strong bg-surface text-sm font-semibold"
          >
            <EditIcon size={16} />
            Edit
          </Link>
          <button
            type="button"
            onClick={() => {
              store.moveVehicleToWishlist(vehicle.id);
              toast("Moved to wishlist");
              router.push("/wishlist");
            }}
            className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-border-strong bg-surface text-sm font-semibold"
          >
            <HeartIcon size={16} />
            To wishlist
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="col-span-2 flex h-12 items-center justify-center gap-1.5 rounded-xl border border-danger/40 bg-danger/10 text-sm font-semibold text-danger"
          >
            <TrashIcon size={16} />
            Delete car
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this car?"
        message={`"${vehicle.model_name}" and its copies will be removed from your collection. You can undo this straight away.`}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          store.softDeleteVehicle(vehicle.id);
          toast("Car deleted", "info", {
            label: "Undo",
            onClick: () => store.restoreVehicle(vehicle.id),
          });
          router.push("/collection");
        }}
      />
      <ConfirmDialog
        open={confirmDeleteCopy !== null}
        title="Delete this copy?"
        message="Only this physical copy is removed — the release entry stays."
        onCancel={() => setConfirmDeleteCopy(null)}
        onConfirm={() => {
          if (confirmDeleteCopy) {
            store.deleteItem(confirmDeleteCopy);
            toast("Copy deleted");
          }
          setConfirmDeleteCopy(null);
        }}
      />
    </div>
  );
}
