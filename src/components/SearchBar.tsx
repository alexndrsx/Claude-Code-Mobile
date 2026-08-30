"use client";

import { forwardRef, useRef } from "react";
import { SearchIcon, XIcon } from "./ui/Icons";

export const SearchBar = forwardRef<
  HTMLInputElement,
  {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    autoFocus?: boolean;
    large?: boolean;
  }
>(function SearchBar({ value, onChange, placeholder, autoFocus, large }, ref) {
  const innerRef = useRef<HTMLInputElement | null>(null);
  const setRefs = (el: HTMLInputElement | null) => {
    innerRef.current = el;
    if (typeof ref === "function") ref(el);
    else if (ref) ref.current = el;
  };

  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-faint">
        <SearchIcon size={large ? 22 : 18} />
      </span>
      <input
        ref={setRefs}
        type="search"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onPointerUp={(e) => {
          // iOS quirk: an autofocused input inside an embedded frame can be
          // left "focused" without the keyboard ever opening — and tapping
          // the already-focused field does nothing. Cycle focus on touch so
          // the keyboard reliably appears.
          const el = innerRef.current;
          if (e.pointerType === "touch" && el && document.activeElement === el) {
            el.blur();
            setTimeout(() => el.focus(), 0);
          }
        }}
        placeholder={placeholder ?? "Search your collection…"}
        aria-label={placeholder ?? "Search your collection"}
        className={`w-full rounded-2xl border border-border-base bg-surface-2 pr-11 text-foreground placeholder:text-faint focus:border-accent focus:outline-none ${
          large ? "h-14 pl-12 text-lg" : "h-12 pl-11 text-base"
        }`}
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange("")}
          className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-faint active:text-foreground"
        >
          <XIcon size={18} />
        </button>
      )}
    </div>
  );
});
