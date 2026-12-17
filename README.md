# Co-buy (working name)

A private planning workspace for people who already trust each other and are exploring a joint home
purchase in India. Pilot market: Hyderabad, Telangana.

It is a planning and record-keeping tool. It is **not** a lender, loan marketplace, real estate agent,
law firm, title verifier, escrow service or investment adviser, and it never collects, holds or moves money.

The Phase 0 plan (requirements, threat model, compliance checklist, test plan) is the source of truth for
scope. This repository currently contains **Phase 1: foundation**, **Phase 2: co-buyer workspace**, **Phase 3: scenarios and professional handoff** and **Phase 4: legal preparation**.

## What Phase 1 includes

- Email magic-link sign-in with hashed single-use tokens (15 min), database sessions (30 days absolute,
  7 days idle), sign out, sign out everywhere, and rate limits on sign-in and group creation.
- Consent records (purpose, notice version, time, withdrawal) and a welcome step that requires the current
  notice versions. The notices are **drafts** awaiting counsel.
- Markets as data (`in-tg-hyderabad`), groups, memberships with owner/member roles, leave group with
  confirmation, account deletion request with confirmation and cancel.
- Append-only audit events.
- Group isolation enforced twice: every data-access call runs in `withUser()`, and Postgres row-level
  security limits the app role to the caller's groups.
- Design tokens, accessible form components, responsive shell, skip link, error and not-found pages.
- Nonce-based Content-Security-Policy and security headers (`src/proxy.ts`).

## What Phase 2 adds

- Invitations: owners create a single-use link (7 days), optionally tied to one email address. The link is
  shown once; only its hash is stored. Invitees sign in, see the group and the group notice, and must tick
  consent before joining. Owners can cancel pending invitations. Groups are capped at 6 people, counting
  pending invitations.
- Members page: roles and states (owner, member, left, removed). Owners can make another member an owner,
  step down if another owner remains, and remove members after a confirmation step.
- Your goals: intended use, area, timeline, upfront and monthly contribution ranges, occupancy, constraints
  and thoughts on ownership split. Every item is private by default and has its own "Share with the group"
  switch. Exact salary, balances, PAN, Aadhaar and credit scores are never asked for.
- Shared with group: what each member has chosen to share. Unshared items are removed in the database
  function, not just hidden in the page.
- Readiness checklist: 8 discussion topics (goals, area and budget, timeline, lender co-applicant rules,
  ownership shares, cost split, occupancy and renting, independent lawyer), each with a status and note,
  showing who last updated it. It is a prompt for discussion, not legal advice.

## What Phase 3 adds

- Scenarios: any member can create up to 20 per group and edit them together. The inputs are price, down payment,
  interest rate, tenure, other upfront costs and regular costs. Each input is tagged “Our own figure”, “Rough estimate”
  or “Confirmed by a lender”; the last needs a source note. Nothing is pre-filled: the app supplies no prices, rates
  or stamp duty figures.
- Results: loan, illustrative EMI (reducing-balance formula in decimal.js, 28 digits), regular costs, monthly and
  upfront totals, and interest over the tenure, with the formula and inputs shown. Results are computed on read and
  never stored. A comparison uses only contribution ranges members chose to share.
- Lender rules: platform records quoted word for word from a named lender's page, with product, market, source link
  and date checked. Seeded with three HDFC Bank FAQ statements and one Bank of Baroda statement (see
  `db/migrations/0005_seed_lender_policies.sql`). Groups also keep their own dated notes of what a lender told them;
  only the person who added a note can withdraw it.
- Professionals: a staff-curated directory (category, service area, state, our check and its date, registration
  numbers, payment disclosure), listed alphabetically. Hidden from members while `FLAG_PARTNER_DIRECTORY_PUBLIC` is
  off; staff see a preview. A handoff records the member's consent and gives them the professional's contact details
  plus a summary of only the items they ticked, which **they send themselves**. The app never sends it. Banks and
  housing finance companies get contact details only while `FLAG_LENDER_DATA_HANDOFF` is off. Handoffs are private to
  the member and can be withdrawn.
- Staff area (`/admin`): partners and lender rules. Staff are granted from the command line only (see below), and
  every change is audited. Staff have no view of any group's data.

## What Phase 4 adds

- Co-ownership decisions: the 10 topics from the brief (shares and contributions, who pays what, living there and
  renting, decisions, missed contributions and default, disagreements, life changes, buyouts, selling or leaving,
  heirs). Each has an owner who moves it forward, a status (including “Ask our lawyer”), discussion notes and the
  group's agreed wording. Each person can say “I agree with this wording”; the agreement is tied to a SHA-256 of the
  exact text, so editing the wording makes earlier agreements out of date and everyone reads it again.
- Brief for your lawyer: a printable page of the group's topics, agreed wording, who has agreed, open questions and
  lender notes. It is labelled “not a legal document and not for signing” and has no signature lines.
- Legal template registry (staff): title, purpose, state, version, document link, reviewing lawyer, enrolment number
  and review date. The database refuses “approved” without a reviewer, enrolment, date and document. Members see
  approved templates for their state only when `FLAG_LEGAL_TEMPLATES` is on; it is off, and no templates exist.

## What Phase 5 adds

- Ledger: members record shared expenses (date, what for, category, amount, who paid, how it is shared: equally
  between chosen people or exact amounts per person, and a supporting note) and repayments between members. It shows
  each person's total paid, their part, a balance, and one simple way to settle up. Money is never collected or moved;
  people pay each other outside the app and record it here.
- Append-only history: entries are never edited or deleted. A correction is a new row pointing at the one it replaces,
  with a required reason; cancelling is a correction marked cancelled. Every version, its author and time stay visible.
  The app role has SELECT only on ledger tables; writes go through one database function that checks membership,
  people, split totals and the idempotency key, and writes the audit event (no amounts or notes in the audit trail).
- Deed shares: one member enters each owner's share exactly as the registered sale deed states it (fractions or
  percentages, stored as exact fractions), with the deed's document number, office and registration date. Shares must add up
  to the whole property, unless the deed also names owners outside the group. The others confirm against the deed.
  Corrections are new records; old ones are kept. Nothing in the ledger reads or changes these, and nothing derives
  shares from spending.
- Export: CSV of every version of every entry (formula-safe cells, `no-store`, audited) and a printable statement with
  totals, entries in force and the deed shares shown separately.

## What Phase 6 adds (launch hardening)

- Private goal details (contribution and monthly ranges, locality and notes) are encrypted by the app with
  AES-256-GCM before they reach the database; each value is bound to its member, group and field. Key in
  `FIELD_ENCRYPTION_KEY`, rotation documented in `docs/OPERATIONS.md`.
- Error pages that retry the request and show a support reference instead of error details. (Buttons already show
  their own pending state; a page-level loading screen was tried and removed because streaming it turns a 404 for
  another group's page into a 200.)
- Allow-list JSON logging of server errors (no messages, amounts, notes, emails or tokens), `/api/health`, and a
  daily housekeeping job for expired sign-in links, sessions and rate-limit data.
- Rate limits on ledger, deed and export; stricter request ids.
- Accessibility sweep of every page at 320 px and at 200% text, plus a keyboard-only journey.
- Long ledgers load 50 entries at a time (2,001 entries: 150 KB page, about 230 ms median at 10 concurrent users locally).
- Backup and restore drill (`npm run db:drill`), deployment guide, operations guide and launch checklist in `docs/`.

## Requirements

- Node.js 22+
- PostgreSQL 16 (local), or a managed Postgres in `ap-south-1` for deployed environments

## Local setup

```bash
npm install
npm run db:setup:local          # creates roles cobuy_owner / cobuy_app and databases cobuy_dev / cobuy_test
cp .env.example .env.local      # development values only
npm run db:migrate              # migrates cobuy_dev as the owner role
npm run db:migrate:test         # migrates cobuy_test
npm run dev                     # http://localhost:3000; sign-in links print to the server console
```

`db:setup:local` uses `sudo -u postgres psql`. Set `PSQL` to override, for example
`PSQL="psql -h localhost -U postgres"`.

## Granting staff access

Staff (platform admins) can edit lender rules and the partner directory. The person must have signed in once.

```bash
MIGRATION_DATABASE_URL=... npm run admin -- grant person@example.com "reason"
MIGRATION_DATABASE_URL=... npm run admin -- revoke person@example.com
```

## Environment variables

| Name | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | Runtime connection as the **app role** (no ownership, no BYPASSRLS) |
| `MIGRATION_DATABASE_URL` | for migrations | Schema owner connection, used only by `npm run db:migrate` |
| `APP_URL` | yes | Public base URL for sign-in links; `https://` turns on `__Host-` secure cookies |
| `RATE_LIMIT_SECRET` | yes | 32+ characters; keys the hashes of IPs and emails in rate-limit buckets |
| `EMAIL_TRANSPORT` | yes | `console` (dev), `file` (e2e) or `log` (private test site only, needs `APP_STAGE=staging`). `console` and `file` are refused on a non-localhost production URL. No real provider yet |
| `APP_STAGE` | on a real host | `local` (default), `staging` (test-site banner, allows `log` email) or `production` |
| `DATABASE_POOLER` | no | `transaction` when `DATABASE_URL` is a transaction-mode pooler such as Supabase port 6543 |
| `EMAIL_OUTBOX_DIR` | with `file` | Where the e2e sender writes messages |
| `FIELD_ENCRYPTION_KEY` | yes | `v1:<base64 of 32 bytes>`; encrypts private goal details. The development key in `.env.example` is refused in production. Losing it makes those details unreadable, backups included |
| `FIELD_ENCRYPTION_PREVIOUS_KEYS` | after rotation | Old keys, comma-separated, read-only |
| `CRON_SECRET` | in production | 32+ characters; Vercel Cron's bearer token for `/api/cron/housekeeping`. Unset: that route returns 404 |
| `FLAG_*` | no | Feature flags, all default `false`. See `docs/FEATURE_FLAGS.md` |

Never commit `.env.local` or real credentials. The values in `.env.example` and `scripts/db-setup-local.sh`
are local development placeholders.

## Migrations

Plain SQL files in `db/migrations`, applied in order by `scripts/migrate.ts` and recorded in
`schema_migrations`. Each runs in one transaction. Migrations run as the owner role; the app never does.

## Commands

| Command | What it does |
| --- | --- |
| `npm run check` | Lint, type check, unit and integration tests |
| `npm run test:unit` | Pure functions: money, dates, validation, env guard, copy lint |
| `npm run test:integration` | Real Postgres (`cobuy_test`) as the app role: RLS, auth, consent, groups, invitations, profiles, checklist, scenarios, lender records, partners, handoffs |
| `npm run admin` | Grant or revoke staff access (owner connection) |
| `npm run test:e2e` | Production build + Playwright on mobile (Pixel 7), tablet (768) and desktop (1280), with axe |

If Playwright cannot download browsers, set `CHROME_PATH=/usr/bin/google-chrome`.

## Deployment (not done yet)

Nothing has been deployed. See `docs/DEPLOYMENT.md` (Vercel `bom1`, Postgres in `ap-south-1`, roles, secrets,
checks), `docs/OPERATIONS.md` (backups, restore drill, monitoring, key rotation, incidents) and
`docs/LAUNCH_CHECKLIST.md` (what counsel, lenders and you still need to answer, and which flags stay off).

## Known limitations

- No email provider: sign-in only works locally (console or file transport).
- Terms and privacy notice are placeholders marked "Draft for review".
- Ledger: no receipts or file uploads (notes are text only), no recurring entries, no "due but unpaid" status for an
  expense (an entry records money already paid), and no split by deed share. The ledger page shows 50 entries at a time,
  but the server still reads the whole ledger to work out balances; fine for thousands of entries, revisit beyond that.
- Deed shares can only name people who are or were in the group; other owners are covered by the "owners outside this
  group" box, without names.
- Former members can't export "their own period" themselves yet; the plan's on-request export needs a support process.
- No lawyer has reviewed any template; the co-ownership topics are prompts, not advice.
- The partner directory is empty: nobody has been checked and listed. It stays hidden from members until approvals are recorded.
- Stamp duty and registration figures are not provided (`FLAG_JURISDICTION_COSTS` off); members type their own estimate.
- Lender rules need regular re-checking by staff; the seeded ones were checked on 8 and 9 Dec 2026.
- There is no demo-data seed script; staff can mark records “Demo data” only when `FLAG_DEMO_SEED` is on (never in production).
- Emailed invitations need an email provider; until then owners share the link themselves.
- Account deletion is recorded and audited but not yet carried out; erasure waits for counsel's retention rules.
- A sole owner must make someone else an owner before leaving a group that still has members.
- Rate limiting is a database fixed window; adequate for the pilot, revisit with real traffic.
- No error-tracking service yet; server errors go to JSON logs only.
- Product name "Co-buy" is a placeholder.
