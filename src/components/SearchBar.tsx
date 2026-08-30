"use client";

import { forwardRef } from "react";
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
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-faint">
        <SearchIcon size={large ? 22 : 18} />
      </span>
      <input
        ref={ref}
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
