import { CheckIcon, HeartSolidIcon } from "./ui/Icons";

/**
 * The instant "do I own this?" answer used in search results and Shop Mode.
 * Green = owned, amber = wishlisted, neutral = not in collection.
 */
export function OwnershipPill({
  quantity,
  wishlisted,
  large = false,
}: {
  quantity: number;
  wishlisted: boolean;
  large?: boolean;
}) {
  const base = large
    ? "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-bold uppercase tracking-wide"
    : "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide";

  if (quantity > 0) {
    return (
      <span className={`${base} bg-success-soft text-success`}>
        <CheckIcon size={large ? 16 : 12} />
        Owned{quantity > 1 ? ` × ${quantity}` : ""}
      </span>
    );
  }
  if (wishlisted) {
    return (
      <span className={`${base} bg-warning-soft text-warning`}>
        <HeartSolidIcon size={large ? 14 : 11} />
        Wishlist
      </span>
    );
  }
  return (
    <span className={`${base} bg-surface-3 text-faint`}>Not owned</span>
  );
}
