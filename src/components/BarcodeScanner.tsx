"use client";

import { useEffect, useRef, useState } from "react";
import { createBarcodeDetector } from "@/lib/scanner";
import { XIcon } from "./ui/Icons";

/**
 * Camera barcode scanner overlay. Detected codes are handed to the caller as
 * search input — never treated as a definitive car identification.
 */
export function BarcodeScanner({
  onDetected,
  onClose,
}: {
  onDetected: (code: string) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    const detector = createBarcodeDetector();

    async function start() {
      if (!detector) {
        setError("Barcode scanning isn't supported in this browser.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
        const video = videoRef.current;
        if (!video || stopped) return;
        video.srcObject = stream;
        await video.play();
        const tick = async () => {
          if (stopped || !videoRef.current) return;
          try {
            const codes = await detector!.detect(videoRef.current);
            if (codes.length > 0 && codes[0].rawValue) {
              onDetected(codes[0].rawValue);
              return;
            }
          } catch {
            // detection can fail on individual frames — keep going
          }
          raf = requestAnimationFrame(() => void tick());
        };
        raf = requestAnimationFrame(() => void tick());
      } catch {
        setError("Couldn't access the camera. Check permissions and try again.");
      }
    }
    void start();

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onDetected]);

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-black">
      <div
        className="flex items-center justify-between px-4 py-3"
        style={{ paddingTop: "calc(env(safe-area-inset-top) + 12px)" }}
      >
        <h2 className="font-semibold text-white">Scan barcode</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close scanner"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white"
        >
          <XIcon size={20} />
        </button>
      </div>
      {error ? (
        <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <p className="text-sm text-white/80">{error}</p>
          <button
            type="button"
            onClick={onClose}
            className="mt-4 h-11 rounded-xl bg-white/15 px-5 text-sm font-semibold text-white"
          >
            Type it instead
          </button>
        </div>
      ) : (
        <>
          <div className="relative flex-1 overflow-hidden">
            <video
              ref={videoRef}
              className="h-full w-full object-cover"
              muted
              playsInline
            />
            <div className="pointer-events-none absolute inset-x-10 top-1/2 h-28 -translate-y-1/2 rounded-2xl border-2 border-white/70" />
          </div>
          <p
            className="px-6 py-4 text-center text-xs text-white/60"
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 16px)" }}
          >
            Barcodes narrow the search — they don&apos;t always identify the
            exact casting. You can always type instead.
          </p>
        </>
      )}
    </div>
  );
}
