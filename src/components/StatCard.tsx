export function StatCard({
  label,
  value,
  sub,
  accent = false,
}: {
  label: string;
  value: string;
  sub?: React.ReactNode;
  accent?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-border-base bg-surface p-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">
        {label}
      </p>
      <p
        className={`display-figure mt-1 text-[2rem] leading-none ${
          accent ? "text-accent" : ""
        }`}
      >
        {value}
      </p>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </div>
  );
}
