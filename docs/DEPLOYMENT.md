# Deployment guide

Nothing has been deployed. This is the planned path for the private pilot. Follow it in order;
each step says how to check it worked. Don't deploy until the launch checklist (`docs/LAUNCH_CHECKLIST.md`)
says the pilot can start.

## 1. Choose the hosts (India region)

| Piece | Planned choice | Region |
| --- | --- | --- |
| Web app | Vercel project, functions pinned to `bom1` (Mumbai) by `vercel.json` | Mumbai |
| Database | Managed Postgres 16 in `ap-south-1` (Supabase used as plain Postgres, or AWS RDS) | Mumbai |
| Email | Not chosen yet (launch checklist item 10) | — |
| Error tracking | Not chosen; structured JSON logs only for now (see "Observability" in `OPERATIONS.md`) | — |

Neon has no India region, so it isn't used here. Whether India hosting is legally required is checklist item 10.

## 2. Create the database roles

Connect as the database's admin user and run (choose long random passwords; store them only in the host's secret store):

```sql
CREATE ROLE cobuy_owner LOGIN PASSWORD '<owner password>';
CREATE ROLE cobuy_app LOGIN PASSWORD '<app password>' NOBYPASSRLS;
CREATE DATABASE cobuy OWNER cobuy_owner;
\c cobuy
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO cobuy_app;
ALTER SCHEMA public OWNER TO cobuy_owner;
```

Check: `SELECT rolbypassrls FROM pg_roles WHERE rolname = 'cobuy_app'` returns `f`. On Supabase, don't connect the
app as `postgres` or `service_role`: both bypass row-level security.

Require TLS on both connection strings (`?sslmode=require`, or `verify-full` with the provider's CA).

## 3. Run the migrations

From a trusted machine (not the web app):

```bash
MIGRATION_DATABASE_URL='postgres://cobuy_owner:…@…/cobuy?sslmode=require' npx tsx scripts/migrate.ts
```

Check: it prints `applied 0001_…` through `applied 0009_encrypt_profiles.sql`, and a second run prints `migrations up to date`.

## 4. Set the environment on Vercel (Production)

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | the **cobuy_app** connection string, with TLS |
| `APP_URL` | the public `https://` address |
| `RATE_LIMIT_SECRET` | 32+ random characters: `openssl rand -base64 48` |
| `FIELD_ENCRYPTION_KEY` | a new key: `node -e "console.log('v1:'+require('crypto').randomBytes(32).toString('base64'))"`. **Keep a copy in a password manager**: without it, private goal details can't be read, including from backups |
| `CRON_SECRET` | 32+ random characters (Vercel Cron sends it automatically) |
| `EMAIL_TRANSPORT` | the chosen provider, once added. The app refuses to start in production with `console` or `file` |
| `FLAG_*` | leave unset (all off); see the launch checklist |

Never set `MIGRATION_DATABASE_URL` on the web app. The app refuses the development encryption key and demo data in production.

## 5. Deploy and check

1. Deploy `main`. Build command `next build`; no other settings.
2. `curl https://<host>/api/health` returns `{"ok":true}`.
3. Response headers on `/sign-in` include `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`.
4. Vercel → Settings → Cron Jobs lists `/api/cron/housekeeping` daily at 21:30 UTC (3:00 am IST). Trigger it once; it returns `{"ok":true,…}`.
5. Sign in with a staff account, then grant staff access from a trusted machine:
   `MIGRATION_DATABASE_URL=… npm run admin -- grant you@example.com "pilot staff"`.
6. Run the backup and restore drill against a copy (see `OPERATIONS.md`) before inviting anyone.

## Private test site (staging)

A staging deployment lets the team click through the app before launch. It is not a launch.

- Vercel project with **Deployment Protection** on (Vercel Authentication), so only team members can open it.
- Its own database (Supabase, Mumbai), its own keys. Never reuse staging keys in production.
- `APP_STAGE=staging` shows a "Private test site" banner on every page.
- `EMAIL_TRANSPORT=log` writes sign-in and invite emails to Vercel → Logs instead of sending them. The log
  line holds the recipient's email and a live sign-in link, so only test accounts should be used, and the
  production site must use a real provider (the app refuses `log` unless `APP_STAGE=staging`).
- With Supabase's transaction pooler (port 6543), set `DATABASE_POOLER=transaction`. Supabase's direct
  connection is IPv6-only, which Vercel functions can't reach.

## 6. Rolling back

The app is stateless: redeploy the previous Vercel deployment ("Promote to Production"). Migrations are
forward-only; a migration that has to be undone gets a new migration. Take a backup before each migration in production.
