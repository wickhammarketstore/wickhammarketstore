# Click & Collect

A reusable click & collect ordering system for independent shops: customers browse the live catalog, place an
order and pay/collect in store; staff manage orders and stock in a separate admin portal.

- **Frontend:** Next.js (static export) on Cloudflare Pages: no server to run.
- **Backend:** Supabase (Postgres + Auth + Realtime + Storage). All access control is enforced in the
  database with Row Level Security, so the browser keys are safe to ship.
- **One deployment per store:** each store gets its own Supabase project and its own Pages project/domain.
  Nothing store-specific lives in the code. Name, branding, hours and categories come from the single
  row in the `stores` table.

## Routes

| Customer | Staff |
| --- | --- |
| `/` catalog (in-stock items only, updates live) | `/admin/login` staff-only sign in |
| `/login`, `/signup` | `/admin` incoming orders, newest first, live |
| `/cart` | `/admin/orders/<id>` mark Packed & Ready → Collected |
| `/checkout` place order, no payment | `/admin/products` add, edit, toggle in-stock |
| `/orders` order history with live status | |

## How it's put together

| Piece | Where |
| --- | --- |
| Schema, RLS, realtime, storage bucket, `place_order` function | `supabase/migrations/` |
| The store's config row (only store-specific data) | `supabase/seed.sql` |
| Create/promote a staff account | `scripts/create-staff.mjs` |
| Supabase client, auth/roles, cart, store config | `src/lib/` |
| Pages | `src/app/` |

Key rules enforced by the database, not the UI:

- Signups are always `customer`. The role can only be changed with the service-role key.
- Orders are created only through `place_order()`, which re-checks stock and uses the **database** price.
- Customers can read only their own orders; only staff can change products or order status.
- Order status only moves forward: `placed → packed → collected`.
- Staff cannot read customer profiles. Orders carry a name snapshot for pickup.

## Local development

```bash
npm install
cp .env.example .env.local   # fill in Supabase URL + anon key
npm run dev                  # http://localhost:3000
npm run build                # static site in ./out
npm run preview              # serve ./out with Cloudflare's runtime (honours _redirects)
```

`npm run build` also runs `scripts/postbuild.mjs`, which writes the flat-named page-data files Next 16's
static export needs on Cloudflare Pages. Without it, in-app navigation 404s.

### Testing on a real phone

1. Stop any running `npm run dev`, then run `npm run dev:phone` (listens on your Wi-Fi network, not only this PC).
2. Find the PC's address with `ipconfig` (the "IPv4 Address", e.g. `192.168.1.4`).
3. On a phone connected to the **same Wi-Fi**, open `http://<that address>:3000`.
4. If Windows Firewall asks about Node.js, allow it on **private** networks only.

For inspecting the phone's page: Android: USB debugging + `chrome://inspect` in desktop Chrome. iPhone: Safari Web Inspector (needs a Mac).

## Products: bulk import

```bash
npm run build-products                                             # rebuild Wickham's list from invoices
npm run import-products -- store-data/wickham/products.csv         # dry run: shows what would change
npm run import-products -- store-data/wickham/products.csv --apply # write to the database
```

Products are matched on their code (`sku`). Re-running adds new products and updates name, category, price
and 18+. It never overwrites stock status or photos set by staff, and never deletes anything.

## Verification

Both suites run against the real Supabase project in `.env.local` (they need `SUPABASE_SERVICE_ROLE_KEY` and
`TEST_STAFF_EMAIL` / `TEST_STAFF_PASSWORD`). They create throwaway `ZZTEST`/`ZZE2E` data and delete it afterwards.

```bash
node tests/security.mjs                                      # 36 database-level access-rule checks
npx playwright install chromium                              # once
BASE_URL=http://localhost:8788 node tests/e2e.mjs            # full checklist in two browser sessions
BASE_URL=https://wickhammarketstore.co.uk node tests/e2e.mjs # same checklist against the live site
```

## Onboarding a new store

1. Clone this repo.
2. Create a new Supabase project (pick the region nearest the shop).
3. Apply the schema: `npx supabase link --project-ref <ref>` then `npx supabase db push`
   (or paste the migration file into the SQL editor).
4. Copy `supabase/seed.sql`, edit the values for the new store, and run it once.
5. In Supabase → Authentication → URL configuration, set the Site URL to the store's domain.
   Decide on email confirmation (off = customers can order straight after signup).
6. Create the first staff account:
   `SUPABASE_SERVICE_ROLE_KEY=... node scripts/create-staff.mjs staff@shop.com 'password' 'Name'`
7. Create a Cloudflare Pages project, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   as environment variables, build command `npm run build`, output directory `out`, and attach the domain.
   (Or build locally and `npx wrangler pages deploy out --project-name <name>`.)

No application code changes are needed.

## Out of scope (this phase)

Online payment, SMS/email notifications (an email alert can be added later with Resend), delivery.
