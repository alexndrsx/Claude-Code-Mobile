"use client";

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
} from "react";
import { CheckIcon, XIcon } from "./Icons";

/** Tasteful toasts instead of alert(). */

export interface Toast {
  id: number;
  message: string;
  kind: "success" | "error" | "info";
  action?: { label: string; onClick: () => void };
}

interface ToastContextValue {
  toast: (
    message: string,
    kind?: Toast["kind"],
    action?: Toast["action"],
  ) => void;
}

const ToastContext = createContext<ToastContextValue>({ toast: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((t) => t.filter((x) => x.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, kind: Toast["kind"] = "success", action?: Toast["action"]) => {
      const id = nextId.current++;
      setToasts((t) => [...t.slice(-2), { id, message, kind, action }]);
      setTimeout(() => dismiss(id), action ? 6000 : 3200);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 z-[60] flex flex-col items-center gap-2 px-4"
        style={{ bottom: "calc(env(safe-area-inset-bottom) + 84px)" }}
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="animate-toast-in pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-xl border border-border-strong bg-surface-2 px-4 py-3 shadow-xl shadow-black/40"
          >
            <span
              className={
                t.kind === "success"
                  ? "text-success"
                  : t.kind === "error"
                    ? "text-danger"
                    : "text-accent"
              }
            >
              {t.kind === "error" ? (
                <XIcon size={18} />
              ) : (
                <CheckIcon size={18} />
              )}
            </span>
            <p className="flex-1 text-sm text-foreground">{t.message}</p>
            {t.action && (
              <button
                type="button"
                className="text-sm font-semibold text-accent"
                onClick={() => {
                  t.action?.onClick();
                  dismiss(t.id);
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
