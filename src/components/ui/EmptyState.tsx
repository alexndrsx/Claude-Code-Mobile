import Link from "next/link";

export function EmptyState({
  icon,
  title,
  message,
  actionLabel,
  actionHref,
  onAction,
}: {
  icon: React.ReactNode;
  title: string;
  message: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
}) {
  const button = actionLabel ? (
    actionHref ? (
      <Link
        href={actionHref}
        className="mt-6 inline-flex h-12 items-center justify-center rounded-xl bg-accent px-6 font-semibold text-white active:scale-[0.98]"
      >
        {actionLabel}
      </Link>
    ) : (
      <button
        type="button"
        onClick={onAction}
        className="mt-6 inline-flex h-12 items-center justify-center rounded-xl bg-accent px-6 font-semibold text-white active:scale-[0.98]"
      >
        {actionLabel}
      </button>
    )
  ) : null;

  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-surface-2 text-faint">
        {icon}
      </div>
      <h2 className="display-title mt-5 text-xl">{title}</h2>
      <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-muted">
        {message}
      </p>
      {button}
    </div>
  );
}
