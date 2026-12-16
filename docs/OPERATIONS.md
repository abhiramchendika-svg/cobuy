# Operations: backups, monitoring, keys and incidents

## Backups

Expectation for the pilot:

- The managed database takes daily automated backups with **point-in-time recovery for at least 7 days**
  (Supabase Pro or RDS automated backups). Turn this on before the first invitation.
- Before every production migration, take a manual logical backup: `pg_dump --format=custom` as the owner role.
- Backups contain members' private goal details only as ciphertext. They are useless without `FIELD_ENCRYPTION_KEY`,
  so store that key separately from backups, in the team password manager.
- Retention of backups follows the data-retention rules counsel sets (launch checklist item 2); until then, the
  provider default.

Targets: lose at most 24 hours of data with nightly backups alone, or minutes with point-in-time recovery
(recovery point); be back within 4 hours (recovery time).

## Restore drill

`npm run db:drill -- <database>` backs up a database, restores it into a scratch database and checks that:
every table's row count and checksum match; every migration is recorded; row-level security is on for every
table; the app role's grants are unchanged; and the app role sees no group data without a signed-in user. It then
drops the scratch database.

Run it locally after schema changes, and quarterly against a restored copy of production (never against
production itself). Record each run here.

| Date | Source | Result |
| --- | --- | --- |
| 16 Dec 2026 | local `cobuy_test` with 2,001 ledger entries | PASS: 30 tables, 8,043 rows, 516 KB dump, backup 0.1 s, restore 0.3 s |

## Monitoring and logs

- **Uptime**: point an uptime monitor at `GET /api/health` (returns `{"ok":true}`, or 503 when the database is unreachable).
- **Logs**: every uncaught server error is logged once as JSON (`event: "request.error"`) with the route, request
  id, error class, Postgres error code and the digest shown to the user. Messages, stack traces, amounts, notes,
  emails and tokens are never logged; `src/server/log.ts` drops any field not on its allow-list.
- **Support**: when a member reports an error, ask for the reference on the error page and search the logs for that `digest`.
- **Alerts** (set up with the chosen log drain): more than 5 `request.error` lines in 5 minutes; any `health.db`
  line; `cron.housekeeping` missing for a day.

## Daily housekeeping

`/api/cron/housekeeping` (Vercel Cron, 3:00 am IST) deletes expired sign-in links, sessions that expired or were
revoked over 7 days ago, rate-limit hits older than 2 days and idempotency keys older than 30 days. It touches no
group, ledger, deed, consent or audit data. Retention for those waits for counsel (launch checklist item 2);
until then nothing is deleted automatically.

## Rotating the field encryption key

1. Generate a new key with the next version number (`v2:…`).
2. Set `FIELD_ENCRYPTION_KEY=v2:…` and `FIELD_ENCRYPTION_PREVIOUS_KEYS=v1:…`; deploy. New saves use v2, old values still read.
3. Re-encrypt old values (a one-off script that reads and re-saves each profile), then remove the old key.

If a key may have leaked, rotate immediately and treat it as an incident.

## Incidents

1. Contain: revoke sessions (`UPDATE sessions SET revoked_at = now()` as the owner) or turn the app off (Vercel → pause deployment).
2. Preserve: take a backup, export the logs for the period.
3. Assess what personal data was affected, using `audit_events` (who did what and when, without contents).
4. Notify as counsel advises (DPDP breach reporting, launch checklist item 1).
