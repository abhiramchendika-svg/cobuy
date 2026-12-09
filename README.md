# Co-buy (working name)

A private planning workspace for people who already trust each other and are exploring a joint home
purchase in India. Pilot market: Hyderabad, Telangana.

It is a planning and record-keeping tool. It is **not** a lender, loan marketplace, real estate agent,
law firm, title verifier, escrow service or investment adviser, and it never collects, holds or moves money.

The Phase 0 plan (requirements, threat model, compliance checklist, test plan) is the source of truth for
scope. This repository currently contains **Phase 1: foundation**.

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

## Environment variables

| Name | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | Runtime connection as the **app role** (no ownership, no BYPASSRLS) |
| `MIGRATION_DATABASE_URL` | for migrations | Schema owner connection, used only by `npm run db:migrate` |
| `APP_URL` | yes | Public base URL for sign-in links; `https://` turns on `__Host-` secure cookies |
| `RATE_LIMIT_SECRET` | yes | 32+ characters; keys the hashes of IPs and emails in rate-limit buckets |
| `EMAIL_TRANSPORT` | yes | `console` (dev) or `file` (e2e). Both are refused on a non-localhost production URL. No real provider yet |
| `EMAIL_OUTBOX_DIR` | with `file` | Where the e2e sender writes messages |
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
| `npm run test:integration` | Real Postgres (`cobuy_test`) as the app role: RLS, auth, consent, groups |
| `npm run test:e2e` | Production build + Playwright on mobile (Pixel 7), tablet (768) and desktop (1280), with axe |

If Playwright cannot download browsers, set `CHROME_PATH=/usr/bin/google-chrome`.

## Deployment (not done yet)

Nothing has been deployed. The planned target is Vercel (`bom1`) with Postgres in Mumbai
(`ap-south-1`). Before the first deploy: create the two roles in the managed database, run migrations with
the owner URL, set the app URL and secrets in the host's environment, choose an email provider, and
replace the draft notices. Backup and restore expectations are a Phase 6 deliverable.

## Known limitations

- No email provider: sign-in only works locally (console or file transport).
- Terms and privacy notice are placeholders marked "Draft for review".
- Invitations, member profiles, scenarios, partner directory, checklists and the ledger are later phases.
- Account deletion is recorded and audited but not yet carried out; erasure waits for counsel's retention rules.
- Owners cannot yet hand over ownership, so a sole owner with other members cannot leave (by design until Phase 2).
- Rate limiting is a database fixed window; adequate for the pilot, revisit under load in Phase 6.
- Product name "Co-buy" is a placeholder.
