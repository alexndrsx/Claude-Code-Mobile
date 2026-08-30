"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useVault } from "@/lib/store/vault";
import { restoreTheme } from "@/lib/theme";
import { ToastProvider } from "./ui/Toast";
import { MobileNav } from "./MobileNav";
import { OfflineIndicator } from "./OfflineIndicator";

const LOCAL_MODE_KEY = "hwv-local-mode";

export function isLocalModeChosen(): boolean {
  try {
    return localStorage.getItem(LOCAL_MODE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setLocalModeChosen(on: boolean): void {
  try {
    if (on) localStorage.setItem(LOCAL_MODE_KEY, "1");
    else localStorage.removeItem(LOCAL_MODE_KEY);
  } catch {
    // storage unavailable — ignore
  }
}

/** Screens that manage their own chrome (no bottom nav). */
const BARE_ROUTES = ["/login", "/shop"];

export function Providers({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const hydrate = useVault((s) => s.hydrate);
  const authReady = useVault((s) => s.authReady);
  const user = useVault((s) => s.user);
  const supabaseEnabled = useVault((s) => s.supabaseEnabled);

  useEffect(() => {
    restoreTheme();
    void hydrate();
    if (
      "serviceWorker" in navigator &&
      process.env.NODE_ENV === "production" &&
      !process.env.NEXT_PUBLIC_PREVIEW_BUILD
    ) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // offline caching is an enhancement; the app works without it
      });
    }
  }, [hydrate]);

  // Auth gate: when Supabase is configured, require sign-in unless the user
  // explicitly chose local-only mode.
  useEffect(() => {
    if (!supabaseEnabled || !authReady) return;
    if (!user && !isLocalModeChosen() && pathname !== "/login") {
      router.replace("/login");
    }
  }, [supabaseEnabled, authReady, user, pathname, router]);

  const bare = BARE_ROUTES.some((r) => pathname.startsWith(r));

  return (
    <ToastProvider>
      <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col">
        <OfflineIndicator />
        <main
          className="flex-1"
          style={{
            paddingBottom: bare
              ? "env(safe-area-inset-bottom)"
              : "calc(env(safe-area-inset-bottom) + 88px)",
          }}
        >
          {children}
        </main>
        {!bare && <MobileNav />}
      </div>
    </ToastProvider>
  );
}
