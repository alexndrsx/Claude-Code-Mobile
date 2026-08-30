"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { setLocalModeChosen } from "@/components/Providers";
import { useToast } from "@/components/ui/Toast";
import { APP_NAME } from "@/lib/config";
import { getSupabase } from "@/lib/supabase/client";
import { useVault } from "@/lib/store/vault";

/**
 * Minimal personal login: email + password, or a magic link. No marketing,
 * no public-registration flow. When Supabase isn't configured the app runs
 * in local-only mode instead.
 */
export default function LoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const user = useVault((s) => s.user);
  const supabaseEnabled = useVault((s) => s.supabaseEnabled);

  const [mode, setMode] = useState<"password" | "magic">("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [magicSent, setMagicSent] = useState(false);

  useEffect(() => {
    if (user || !supabaseEnabled) router.replace("/");
  }, [user, supabaseEnabled, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const supabase = getSupabase();
    if (!supabase || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (mode === "magic") {
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        setMagicSent(true);
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) {
          // First run: offer account creation for this personal app.
          if (error.message.toLowerCase().includes("invalid login")) {
            const { error: signUpError } = await supabase.auth.signUp({
              email,
              password,
            });
            if (signUpError) throw error;
            toast("Account created — check your email if confirmation is on");
          } else {
            throw error;
          }
        }
        setLocalModeChosen(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  const inputCls =
    "h-12 w-full rounded-xl border border-border-base bg-surface-2 px-4 placeholder:text-faint focus:border-accent focus:outline-none";

  return (
    <div
      className="flex min-h-dvh flex-col justify-center px-6"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="mx-auto w-full max-w-sm">
        <h1 className="display-title text-center text-[2.6rem] leading-none">
          {APP_NAME.split(" ").slice(0, -1).join(" ")}{" "}
          <span className="text-accent">{APP_NAME.split(" ").at(-1)}</span>
        </h1>
        <p className="mt-2 text-center text-sm text-muted">
          Sign in to keep your collection safely synced.
        </p>

        {magicSent ? (
          <div className="mt-8 rounded-2xl border border-border-base bg-surface p-5 text-center">
            <p className="font-semibold">Check your email</p>
            <p className="mt-1 text-sm text-muted">
              We sent a sign-in link to {email}.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-8 space-y-3">
            <input
              type="email"
              autoComplete="email"
              inputMode="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              aria-label="Email"
              className={inputCls}
            />
            {mode === "password" && (
              <input
                type="password"
                autoComplete="current-password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 8 characters)"
                aria-label="Password"
                className={inputCls}
              />
            )}
            {error && (
              <p className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="display-title h-12 w-full rounded-xl bg-accent text-lg text-white shadow-md shadow-black/30 disabled:opacity-50"
            >
              {busy
                ? "Working…"
                : mode === "password"
                  ? "Sign in"
                  : "Send magic link"}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode((m) => (m === "password" ? "magic" : "password"));
                setError(null);
              }}
              className="h-11 w-full text-sm font-medium text-muted"
            >
              {mode === "password"
                ? "Email me a magic link instead"
                : "Use a password instead"}
            </button>
          </form>
        )}

        <div className="mt-8 border-t border-border-base pt-5 text-center">
          <button
            type="button"
            onClick={() => {
              setLocalModeChosen(true);
              router.replace("/");
            }}
            className="text-sm font-medium text-faint underline underline-offset-4"
          >
            Continue without an account (this device only)
          </button>
        </div>
      </div>
    </div>
  );
}
