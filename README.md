# FMCU TEAMS & Regional Bestie NSO Portal

Internal web application (PWA) for **FamilyMart Indonesia — Regional Bestie / FMCU Teams** covering daily store visit agendas, visit reporting with PDF/email delivery, live monitoring, executive dashboards, and the **NSO (New Store Opening) Facilitator & QR Portal**.

---

## Main Modules

- **Schedule & Agenda** — Weekly/monthly schedule views, Excel schedule import/export (`TEMPLET EXCEL JADWAL.xlsx` formats), check-in/out & offline attendance queue.
- **Visit Report** — Store visit form with QSC/OPI observations, evidence photo editing & cloud archival, PDF preview/export, Google Sheets Monitoring sync, and email composer.
- **Admin & Executive Portals** — Master store management, live presence map, verified report archive, analytics, and schedule administration.
- **NSO Module (`src/nso`)** — 5-phase facilitator editor (Info, Crew & Behavior, Speed & Accuracy, Team Simulation, Closing Photos/Summary/Leftover Products), plus public QR routes (`/audience/:token`, `/timer/:token`, `/checklist/:token`, `/leftover/:token`) backed by Firebase Firestore (`stores`).

---

## Scripts

```bash
npm install        # Install dependencies (Node >= 20)
npm run dev        # Start local Vite dev server with local API middleware
npm run build      # TypeScript check (tsc) + production build (vite build)
npm run preview    # Preview production dist/ build locally
npm run lint       # Run ESLint across src/ and api/
npm test           # Run Vitest unit tests
```

---

## Project Layout

```text
api/                     Vercel Serverless API routes (auth, proxy, email, sheets, nso)
google-apps-script/      Google Apps Script sources for Drive/Vault automation
scripts/                 Additional GAS sync scripts
src/components/          Visit, Admin, Executive, Schedule, and shared UI components
src/data/                Master stores, verified GDrive reports, Holding Time R23 data
src/nso/                 Isolated NSO module (pages, components, lib, scoped CSS)
src/services/            Sync, Excel, PDF, email, auth, and AI services
src/utils/               Shared date, map, haptics, theme, and Drive helpers
firestore.rules          Firestore security rules for project nso-system
vercel.json              Headers, caching policy, and SPA rewrites
```

---

## Key Environment Variables (Vercel / Server)

Configure these on the server (never commit `.env` files):

- `AUTH_SESSION_SECRET` — Secret key for signing HttpOnly session cookies
- `ADMIN_PIN` / `EXECUTIVE_PIN` / `NSO_SECRET_PIN` — Server-side authorization PINs
- `CLOUDFLARE_D1_API_URL` — Edge API URL for schedules, users, and visit records
- `GOOGLE_SHEETS_WEBHOOK_URL` / `GOOGLE_SHEETS_WEBHOOK_SECRET` — Sheets sync endpoint
- `VISIT_EMAIL_GAS_URL` / `EMAIL_WEBHOOK_SECRET` — Visit email sender GAS endpoint
- `MONITORING_SHEET_WEBHOOK_URL` — Monitoring spreadsheet webhook
- `REQUIRE_COOKIE_AUTH` — Set to `true` to strictly require signed HttpOnly cookies on trusted endpoints

---

## Testing & Deployment Notes

- Local changes are tested with `npm run lint`, `npm test`, `npm run build`, and `npm run dev` before committing or pushing.
- **Note:** `src/nso/lib/firebaseClient.ts` connects directly to the `nso-system` Firestore project; use a dummy store when testing write operations locally.
- Deploy Firestore rules separately when updated: `firebase deploy --only firestore:rules`.
