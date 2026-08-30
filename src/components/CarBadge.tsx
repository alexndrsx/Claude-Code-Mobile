import { FLAG_LABELS, SPECIAL_FLAGS, type Vehicle } from "@/lib/types";

/** Special-edition badges (TH, STH, Premium, ...). */

const BADGE_STYLES: Record<string, string> = {
  is_treasure_hunt: "bg-success-soft text-success",
  is_super_treasure_hunt: "bg-warning-soft text-warning",
  is_premium: "bg-accent-soft text-accent",
  is_chase: "bg-accent-soft text-accent",
  is_rlc: "bg-danger/15 text-danger",
  is_zamac: "bg-surface-3 text-muted",
  is_mainline: "bg-surface-3 text-muted",
  is_error: "bg-danger/15 text-danger",
  is_custom: "bg-surface-3 text-muted",
};

export function CarBadge({
  flag,
  small = false,
}: {
  flag: (typeof SPECIAL_FLAGS)[number];
  small?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center rounded font-display font-semibold uppercase tracking-[0.07em] ${
        BADGE_STYLES[flag] ?? "bg-surface-3 text-muted"
      } ${small ? "px-1.5 py-0.5 text-[9px]" : "px-2 py-1 text-[11px]"}`}
    >
      {FLAG_LABELS[flag]}
    </span>
  );
}

/** All active badges for a vehicle. Mainline is hidden in small mode (noise). */
export function CarBadges({
  vehicle,
  small = false,
  limit,
}: {
  vehicle: Vehicle;
  small?: boolean;
  limit?: number;
}) {
  let flags = SPECIAL_FLAGS.filter((f) => vehicle[f]);
  if (small) flags = flags.filter((f) => f !== "is_mainline");
  if (limit) flags = flags.slice(0, limit);
  if (flags.length === 0) return null;
  return (
    <div className={`flex flex-wrap ${small ? "gap-1" : "gap-1.5"}`}>
      {flags.map((f) => (
        <CarBadge key={f} flag={f} small={small} />
      ))}
    </div>
  );
}
