"use client";

import { useEffect, useId, useState } from "react";
import {
  catalogThumb,
  groupCatalogMatches,
  searchCatalog,
  type CatalogGroup,
  type CatalogRelease,
} from "@/lib/catalog";
import { CarIcon } from "./ui/Icons";

/**
 * Car-name input with release-catalog autocomplete. Typing "nissan s" drops
 * down Silvias and Skylines; a single-release row hands the full release to
 * `onSelect`, a multi-release casting fills the name (drill-down: the
 * dropdown re-queries and lists that casting's releases).
 */
export function CatalogNameField({
  label,
  value,
  onChange,
  onSelect,
  onPickCasting,
  placeholder,
  required,
  autoFocus,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSelect: (release: CatalogRelease) => void;
  /** Called when a multi-release casting row is picked (name already set). */
  onPickCasting?: (sample: CatalogRelease) => void;
  placeholder?: string;
  required?: boolean;
  autoFocus?: boolean;
  disabled?: boolean;
}) {
  const [groups, setGroups] = useState<CatalogGroup[]>([]);
  const [focused, setFocused] = useState(false);
  const [appliedName, setAppliedName] = useState<string | null>(null);
  const listId = useId();

  useEffect(() => {
    const name = value.trim();
    const timer = setTimeout(() => {
      if (disabled || name.length < 3) {
        setGroups([]);
      } else {
        void searchCatalog(name).then((matches) =>
          setGroups(groupCatalogMatches(matches)),
        );
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [value, disabled]);

  const open =
    !disabled &&
    focused &&
    groups.length > 0 &&
    value.trim().length >= 3 &&
    value.trim() !== appliedName;

  function pick(g: CatalogGroup) {
    if (g.release) {
      setAppliedName(g.release.name);
      onSelect(g.release);
    } else {
      onChange(g.name);
      onPickCasting?.(g.sample);
    }
  }

  return (
    <div className="relative">
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-muted">
          {label}
          {required && <span className="text-accent"> *</span>}
        </span>
        <input
          type="text"
          value={value}
          required={required}
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-controls={listId}
          autoFocus={autoFocus}
          onChange={(e) => {
            onChange(e.target.value);
            setAppliedName(null);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 150)}
          placeholder={placeholder}
          className="h-12 w-full rounded-xl border border-border-base bg-surface-2 px-3.5 text-foreground placeholder:text-faint focus:border-accent focus:outline-none"
        />
      </label>
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Catalog suggestions"
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-border-strong bg-surface-2 shadow-xl shadow-black/40"
        >
          {groups.map((g) => (
            <li key={`${g.name}-${g.release?.year ?? "all"}-${g.release?.series ?? ""}`}>
              <button
                type="button"
                role="option"
                aria-selected={false}
                onPointerDown={(e) => {
                  e.preventDefault();
                  pick(g);
                }}
                className="flex w-full items-center gap-3 border-b border-border-base px-3 py-2.5 text-left last:border-b-0 active:bg-surface-3"
              >
                {g.sample.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element -- external catalog thumbnail
                  <img
                    src={catalogThumb(g.sample.image_url)}
                    alt=""
                    loading="lazy"
                    className="h-10 w-10 shrink-0 rounded-lg bg-surface-3 object-contain"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.visibility =
                        "hidden";
                    }}
                  />
                ) : (
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-faint">
                    <CarIcon size={20} />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {g.name}
                  </span>
                  <span className="block truncate text-xs text-muted">
                    {g.release
                      ? [
                          g.release.year,
                          g.release.series &&
                            `${g.release.series}${g.release.series_number ? ` ${g.release.series_number}` : ""}`,
                          g.release.colour,
                        ]
                          .filter(Boolean)
                          .join(" · ") ||
                        [g.release.make, g.release.category]
                          .filter(Boolean)
                          .join(" · ")
                      : [
                          `${g.count} releases`,
                          g.sample.make ?? g.sample.category,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                  </span>
                </span>
                {g.release && (
                  <span className="shrink-0 rounded-lg bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">
                    Fill
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
