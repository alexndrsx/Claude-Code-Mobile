# Hot Wheels Vault

A personal Hot Wheels collection manager, built as a mobile-first Progressive
Web App. Its whole reason for existing is one moment: **you're standing in a
shop holding a car, and within seconds you know whether you already own it,
how many copies you have, and what variation yours is.**

The app name lives in [`src/lib/config.ts`](src/lib/config.ts) if you ever
want to change it.

## What it does

- **Shop Mode** — a stripped-down screen with a huge search field and loud
  colour-coded answers: green *OWNED × 2* (with your variants listed), amber
  *WISHLIST*, neutral *NOT IN COLLECTION*, plus a one-tap "Add to collection".
- **Fast, forgiving search** across model, make, series, collector number,
  year, colour, casting and notes — "gtr" finds GT-R, "82 supra" works.
- **Collection** in a photo-forward grid with badges (Treasure Hunt, Super TH,
  Premium, Chase, Zamac, RLC…), full filtering (year, series, make, colour,
  carded/loose, storage location, duplicates…) and ten sort orders.
- **Duplicates done right** — one release entry, many physical copies, each
  copy with its own carded/loose state, condition, price, store and storage
  location.
- **Wishlist** with priorities (low → grail), target prices, and a
  *Mark as acquired* flow that moves the data into your collection.
- **Value tracking** — every estimated-value update is stored as history, so
  you get per-car charts, gain/loss vs what you paid, and a Market screen with
  biggest risers/fallers over 30/90/365 days. Pricing sits behind a
  `PriceProvider` interface (currently `ManualPriceProvider`) so marketplace
  APIs can slot in later without touching the UI.
- **Photos** — camera or library, compressed on-device before upload, multiple
  images per car with primary/reorder/delete.
- **Barcode scanning** (where the browser supports `BarcodeDetector`) as a
  search aid — barcodes don't uniquely identify castings, so there's always a
  manual path.
- **Card scanning — free, on-device** — photograph the card and *Scan card*
  reads the printed text with OCR running entirely in your browser
  (Tesseract compiled to WebAssembly, self-hosted, works offline once
  cached) and a rules-based parser extracts the model name, make, series,
  series/mainline numbers, collector number and © year, prefilling the Add
  form. No tokens, no API calls, no cost. The engine (~6 MB) downloads once
  on first scan.
- **Release catalog** — a bundled reference database of Hot Wheels releases.
  Type or scan a name and matching releases appear with a one-tap **Fill**
  that completes the series, year, numbers and colour; the scanner also
  auto-fills its gaps from the catalog when exactly one release matches.
  The starter set covers ~90 popular castings (release-level detail only
  where verified). To build the full catalog, run
  `node scripts/build-catalog.mjs` on a normal internet connection — it
  pulls each casting's release table from the
  [Hot Wheels Wiki](https://hotwheels.fandom.com) via its MediaWiki API
  (content CC-BY-SA, by the wiki's contributors) for the castings listed in
  `scripts/catalog-castings.json` (add your own favourites there), then
  commit the regenerated `src/lib/catalog/data.ts`.
- **AI photo identification** (optional) — the *AI identify* button uses
  Claude vision via a server-side API route for the things OCR can't do:
  loose cars with no card, angled/blurry shots, reading the car's colour,
  and spotting TH/STH/Premium markings from the artwork. Enabled by setting
  `ANTHROPIC_API_KEY` (see below); hidden otherwise. Results prefill, never
  auto-save, and only signed-in users can call the endpoint.
- **Statistics**, **CSV/JSON export**, **JSON restore with preview and
  duplicate detection**, storage-location management, dark/light theme.
- **Offline-first** — the whole collection lives in IndexedDB on the device;
  edits made offline are queued and synced to Supabase when reception returns.
  The app shell is cached by a service worker, so it opens with no signal.

## Tech stack

- [Next.js](https://nextjs.org) (App Router) + TypeScript + Tailwind CSS 4
- [Supabase](https://supabase.com) — Postgres, Auth (email/password + magic
  link), Storage for photos, with Row Level Security on every table
- Zustand for state, `idb-keyval` for the local IndexedDB mirror
- Vitest for tests; hand-rolled service worker for offline caching

## Getting started

### 1. Install and run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000. **Without any configuration the app runs in
local-only mode** — everything works, data is stored in your browser's
IndexedDB. That's fine for a quick look (Settings → *Load sample collection*),
but for real use set up Supabase so your collection survives browser data
being cleared.

### 2. Create the Supabase project (one-off, ~10 minutes)

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** in the Supabase dashboard and run the two files in
   [`supabase/migrations/`](supabase/migrations/) in order:
   - `0001_init.sql` — tables, indexes, Row Level Security
   - `0002_storage.sql` — the `vehicle-images` bucket and its policies

   (Or, with the Supabase CLI: `supabase link` then `supabase db push`.)
3. In **Authentication → Providers** make sure Email is enabled. Under
   **Authentication → Sign In / Up**, you can disable email confirmations to
   keep sign-in friction-free for a personal app.
4. Copy the **Project URL** and **anon/public key** from
   **Settings → API Keys**.

### 3. Configure environment variables

```bash
cp .env.example .env.local
```

Fill in:

```
NEXT_PUBLIC_SUPABASE_URL=https://<your-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
```

Both values are designed to be public (RLS protects the data). Never put the
`service_role` key in this app. `.env*` files are gitignored.

Optionally add `ANTHROPIC_API_KEY` (from
[console.anthropic.com](https://console.anthropic.com)) to enable AI photo
identification. It's used only inside the server route `/api/identify` and is
never sent to the browser; each identification is one small vision request.
Leave it unset and the feature stays hidden.

### 4. First sign-in

Start the app, enter an email and a password (8+ characters) — if the account
doesn't exist yet it's created on the spot. Anything you added while in
local-only mode is claimed by your account and pushed up automatically.

### Sample data

Settings → **Load sample collection** loads ~15 example cars (Skylines,
Supra, RX-7, a Treasure Hunt, a Super TH, premiums, duplicates, a loose car,
wishlist entries). It's all flagged internally as sample data, so
**Remove sample data** wipes it cleanly before you start entering your real
collection. No Hot Wheels imagery is bundled — cards show a placeholder until
you add your own photos.

## Commands

```bash
npm run dev        # dev server
npm run build      # production build
npm run start      # serve the production build
npm run lint       # eslint
npm run typecheck  # tsc --noEmit
npm test           # vitest unit tests
npm run icons      # regenerate PWA icons (scripts/generate-icons.mjs)
```

## Deploying

Any Node-capable host works; [Vercel](https://vercel.com) is the easiest:

1. Push this repo to GitHub and import it in Vercel.
2. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in the
   Vercel project's Environment Variables.
3. Deploy. In Supabase, add your deployed URL under
   **Authentication → URL Configuration** so magic links redirect correctly.

## Installing on your iPhone

1. Open the deployed site in **Safari**.
2. Tap the **Share** button → **Add to Home Screen**.
3. Launch it from the Home Screen icon — it runs fullscreen, respects the
   notch/home-indicator safe areas, and keeps working (read-only search plus
   queued edits) when you lose reception in a shop.

## Backups

- **Settings → Export full backup (JSON)** — everything (releases, copies,
  valuations, wishlist, locations). Keep this somewhere safe periodically.
- **Settings → Export collection (CSV)** — one row per owned copy, for
  spreadsheets.
- **Import** accepts both formats, validates the file, previews what it
  contains, warns about likely duplicates, and never overwrites silently
  (merge is the default; "replace" is explicit and clearly marked).

## Project layout

```
supabase/migrations/   SQL schema, RLS, storage policies
scripts/               icon generator
src/app/               screens (App Router)
src/components/        reusable UI (CarCard, SearchBar, Shop Mode result, …)
src/hooks/             useCollectionSearch
src/lib/               domain logic:
  types.ts             entities (Vehicle = release, CollectionItem = copy)
  store/               zustand store + selectors (filters, sorts, stats)
  sync/                offline outbox + Supabase sync engine
  db/local.ts          IndexedDB persistence
  pricing/provider.ts  PriceProvider interface (ManualPriceProvider today)
  backup.ts            CSV/JSON export + validated import
  search.ts            normalised token search ("gtr" ≈ "GT-R")
  seed.ts              sample data (all rows flagged is_sample)
```

## Security notes

- Every table has Row Level Security: rows are readable/writable only by
  their owner (`auth.uid() = user_id`).
- Storage uploads are restricted to the user's own folder
  (`<user_id>/<image_id>.jpg`); the bucket is public-read with unguessable
  UUID paths — flip it to private + signed URLs if you prefer.
- Only the public URL + anon key ever reach the browser.
- Deletes are soft (recoverable via the Undo toast) for releases, and every
  destructive action asks for confirmation first.
