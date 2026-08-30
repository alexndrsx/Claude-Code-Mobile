"use client";

import { useRef, useState } from "react";
import { imagesFor } from "@/lib/store/selectors";
import { useVault } from "@/lib/store/vault";
import { CarImage } from "./CarImage";
import {
  CameraIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  StarIcon,
  TrashIcon,
  UploadIcon,
} from "./ui/Icons";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { useToast } from "./ui/Toast";

/** Photo management for a vehicle: add, delete, reorder, set primary. */
export function ImageManager({ vehicleId }: { vehicleId: string }) {
  const data = useVault((s) => s.data);
  const addImage = useVault((s) => s.addImage);
  const deleteImage = useVault((s) => s.deleteImage);
  const setPrimaryImage = useVault((s) => s.setPrimaryImage);
  const moveImage = useVault((s) => s.moveImage);
  const { toast } = useToast();
  const cameraRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const images = imagesFor(data, vehicleId);

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        await addImage(vehicleId, file);
      }
      toast(`Photo${files.length > 1 ? "s" : ""} added`);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-3">
      {/* `capture` opens the camera directly; the plain input opens the
          photo library / file picker. */}
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => {
          void handleFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={libraryRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => {
          void handleFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <div className="grid grid-cols-3 gap-2">
        {images.map((img, i) => (
          <div
            key={img.id}
            className="relative overflow-hidden rounded-xl border border-border-base"
          >
            <CarImage image={img} alt={`Photo ${i + 1}`} className="aspect-square w-full" />
            {img.is_primary && (
              <span className="absolute left-1.5 top-1.5 rounded-md bg-accent px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                Primary
              </span>
            )}
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/60 px-1 py-1 backdrop-blur-sm">
              <button
                type="button"
                aria-label="Move earlier"
                disabled={i === 0}
                onClick={() => moveImage(img.id, -1)}
                className="flex h-7 w-7 items-center justify-center rounded text-white disabled:opacity-30"
              >
                <ChevronLeftIcon size={14} />
              </button>
              {!img.is_primary && (
                <button
                  type="button"
                  aria-label="Set as primary"
                  onClick={() => setPrimaryImage(img.id)}
                  className="flex h-7 w-7 items-center justify-center rounded text-white"
                >
                  <StarIcon size={14} />
                </button>
              )}
              <button
                type="button"
                aria-label="Delete photo"
                onClick={() => setConfirmDelete(img.id)}
                className="flex h-7 w-7 items-center justify-center rounded text-danger"
              >
                <TrashIcon size={14} />
              </button>
              <button
                type="button"
                aria-label="Move later"
                disabled={i === images.length - 1}
                onClick={() => moveImage(img.id, 1)}
                className="flex h-7 w-7 items-center justify-center rounded text-white disabled:opacity-30"
              >
                <ChevronRightIcon size={14} />
              </button>
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={() => cameraRef.current?.click()}
          disabled={uploading}
          className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border-strong bg-surface text-muted active:bg-surface-2 disabled:opacity-50"
        >
          <CameraIcon size={22} />
          <span className="text-xs font-medium">
            {uploading ? "Adding…" : "Camera"}
          </span>
        </button>
        <button
          type="button"
          onClick={() => libraryRef.current?.click()}
          disabled={uploading}
          className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border-strong bg-surface text-muted active:bg-surface-2 disabled:opacity-50"
        >
          <UploadIcon size={22} />
          <span className="text-xs font-medium">
            {uploading ? "Adding…" : "Upload"}
          </span>
        </button>
      </div>

      <ConfirmDialog
        open={confirmDelete !== null}
        title="Delete photo?"
        message="This photo will be removed from the car."
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (confirmDelete) {
            deleteImage(confirmDelete);
            toast("Photo deleted");
          }
          setConfirmDelete(null);
        }}
      />
    </div>
  );
}
