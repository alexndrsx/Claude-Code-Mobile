"use client";

import { useVault } from "@/lib/store/vault";
import { CloudOffIcon, RefreshIcon } from "./ui/Icons";

/**
 * Subtle status strip: offline notice and pending-sync count. Renders
 * nothing in the happy path (online, everything synced).
 */
export function OfflineIndicator() {
  const online = useVault((s) => s.online);
  const pendingCount = useVault((s) => s.pendingCount);
  const syncing = useVault((s) => s.syncing);
  const user = useVault((s) => s.user);
  const supabaseEnabled = useVault((s) => s.supabaseEnabled);

  if (!online) {
    return (
      <div
        className="flex items-center justify-center gap-2 bg-warning-soft px-4 py-1.5 text-xs font-medium text-warning"
        style={{ paddingTop: "calc(env(safe-area-inset-top) + 6px)" }}
      >
        <CloudOffIcon size={14} />
        Offline — showing saved collection
        {pendingCount > 0 && ` · ${pendingCount} change${pendingCount === 1 ? "" : "s"} queued`}
      </div>
    );
  }

  if (supabaseEnabled && user && (syncing || pendingCount > 0)) {
    return (
      <div
        className="flex items-center justify-center gap-2 bg-surface-2 px-4 py-1 text-xs font-medium text-muted"
        style={{ paddingTop: "calc(env(safe-area-inset-top) + 4px)" }}
      >
        <span className={syncing ? "animate-spin" : ""}>
          <RefreshIcon size={13} />
        </span>
        {syncing ? "Syncing…" : `${pendingCount} change${pendingCount === 1 ? "" : "s"} to sync`}
      </div>
    );
  }

  return <div style={{ height: "env(safe-area-inset-top)" }} />;
}
