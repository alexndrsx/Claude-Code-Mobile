"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  GridIcon,
  HeartIcon,
  HomeIcon,
  PlusIcon,
  SearchIcon,
} from "./ui/Icons";

const TABS = [
  { href: "/", label: "Home", icon: HomeIcon },
  { href: "/collection", label: "Collection", icon: GridIcon },
  { href: "/add", label: "Add", icon: PlusIcon, emphasised: true },
  { href: "/wishlist", label: "Wishlist", icon: HeartIcon },
  { href: "/search", label: "Search", icon: SearchIcon },
];

export function MobileNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main navigation"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-lg border-t border-border-base bg-surface/90 backdrop-blur-xl"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="flex items-stretch justify-around px-1 py-1.5">
        {TABS.map(({ href, label, icon: IconCmp, emphasised }) => {
          const active =
            href === "/" ? pathname === "/" : pathname.startsWith(href);
          if (emphasised) {
            return (
              <Link
                key={href}
                href={href}
                aria-label={label}
                className="flex min-w-16 flex-col items-center justify-center"
              >
                <span className="flex h-12 w-12 -translate-y-3 items-center justify-center rounded-2xl bg-accent text-white shadow-lg shadow-accent/25 transition-transform active:scale-95">
                  <IconCmp size={26} />
                </span>
              </Link>
            );
          }
          return (
            <Link
              key={href}
              href={href}
              aria-label={label}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-14 min-w-16 flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
                active ? "text-accent" : "text-faint active:text-muted"
              }`}
            >
              <IconCmp size={23} />
              <span className="text-[11px] font-medium">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
