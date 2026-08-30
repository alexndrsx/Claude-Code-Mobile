"use client";

/**
 * Entry point for the single-file artifact preview. Replicates the Next.js
 * routing surface with a tiny hash router and renders the real app pages
 * and providers unchanged.
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Providers } from "@/components/Providers";
// Direct path (not the "next/navigation" alias) so repo-wide tsc type-checks
// against the shim; esbuild resolves both to the same module instance.
import { ParamsContext, useHashLocation } from "./shims/navigation";

import HomePage from "@/app/page";
import CollectionPage from "@/app/collection/page";
import CarDetailPage from "@/app/car/[id]/page";
import EditCarPage from "@/app/car/[id]/edit/page";
import AddPage from "@/app/add/page";
import WishlistPage from "@/app/wishlist/page";
import SearchPage from "@/app/search/page";
import ShopModePage from "@/app/shop/page";
import MarketPage from "@/app/market/page";
import StatsPage from "@/app/stats/page";
import SettingsPage from "@/app/settings/page";
import LoginPage from "@/app/login/page";

const ROUTES: Array<{
  pattern: RegExp;
  params: string[];
  Component: React.ComponentType;
}> = [
  { pattern: /^\/$/, params: [], Component: HomePage },
  { pattern: /^\/collection\/?$/, params: [], Component: CollectionPage },
  { pattern: /^\/car\/([^/]+)\/?$/, params: ["id"], Component: CarDetailPage },
  {
    pattern: /^\/car\/([^/]+)\/edit\/?$/,
    params: ["id"],
    Component: EditCarPage,
  },
  { pattern: /^\/add\/?$/, params: [], Component: AddPage },
  { pattern: /^\/wishlist\/?$/, params: [], Component: WishlistPage },
  { pattern: /^\/search\/?$/, params: [], Component: SearchPage },
  { pattern: /^\/shop\/?$/, params: [], Component: ShopModePage },
  { pattern: /^\/market\/?$/, params: [], Component: MarketPage },
  { pattern: /^\/stats\/?$/, params: [], Component: StatsPage },
  { pattern: /^\/settings\/?$/, params: [], Component: SettingsPage },
  { pattern: /^\/login\/?$/, params: [], Component: LoginPage },
];

function Router() {
  const { pathname } = useHashLocation();
  for (const route of ROUTES) {
    const match = pathname.match(route.pattern);
    if (match) {
      const params: Record<string, string> = {};
      route.params.forEach((name, i) => {
        params[name] = decodeURIComponent(match[i + 1]);
      });
      const { Component } = route;
      return (
        <ParamsContext.Provider value={params}>
          <Component />
        </ParamsContext.Provider>
      );
    }
  }
  return <HomePage />;
}

const root = createRoot(document.getElementById("root")!);
root.render(
  <StrictMode>
    <Providers>
      <Router />
    </Providers>
  </StrictMode>,
);
