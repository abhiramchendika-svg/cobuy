# Security model (Phases 1 to 6)

## Authorization
- The app connects as `cobuy_app`: owns nothing, `NOBYPASSRLS`, no `DELETE` on any table, no access at all
  to `login_tokens`, `sessions`, `rate_limit_hits` or `schema_migrations`.
- Each request resolves the session cookie via `auth_session_user()`, then runs queries in
  `withUser(userId)`, which sets `app.user_id` for the transaction. RLS policies check it.
- Group pages return the same 404 for "does not exist" and "not a member".
- Server actions re-check the session themselves; page checks are not relied on.
- Writes that need several rows or cross-table checks (create group, leave group, sign in) are
  `SECURITY DEFINER` SQL functions with their own checks.

## Invitations and member data (Phase 2)
- Invitation tokens: 32 random bytes in the URL fragment, SHA-256 hash stored, single use, 7 days. The app
  role cannot read `token_hash`; preview and accept go through `SECURITY DEFINER` functions that take the hash.
- Preview needs a signed-in user and reveals only the group name, inviter's name and status. An invitation
  tied to an email address shows "wrong account" to anyone else and cannot be accepted by them.
- Creating, cancelling and role changes are owner-only, checked inside the SQL functions. A group never ends
  up with zero owners, owners cannot be removed by other owners, and the 6-person cap is re-checked at accept.
- Invitation creation is idempotent per form and rate-limited to 20 per user per hour.
- `member_profiles` rows are readable and writable only by their owner (RLS). Other members see them only
  through `app_group_profiles()`, which returns null for every field the owner has not shared.
- Profile saves write an audit event with no field values. Checklist updates must record the caller as author.

## Planning, lender records and handoffs (Phase 3)
- Scenarios, scenario inputs and lender confirmations are group data under the same RLS as Phase 2. Scenario inputs
  carry the group id with a composite foreign key to the scenario, so an input can't be attached to another group's
  scenario. Value ranges, units and “lender confirmed needs a source” are database CHECKs.
- A trigger caps a group at 20 active scenarios. Scenario creation, lender notes and handoffs are rate-limited.
- Audit events for scenarios say that something changed, never the amounts.
- Platform admins live in `platform_admins`, which the app role cannot read or write. `is_platform_admin()` answers for
  the current user only. Admins are granted with the owner connection (`npm run admin`), never through the app.
- `lender_policies` and `partners` are readable by signed-in users only when active or listed; only admins can write.
  Admin pages answer 404 to everyone else. Admins get no access to group data.
- Handoffs are visible only to the member who made them (not other group members, not staff), record the consent
  purpose and version, and can be withdrawn. A handoff can reference only a listed partner and a scenario in the same
  group. The app never transmits a handoff; the member copies the summary.
- The directory and lender-data flags are enforced on the server; the database separately refuses handoffs to
  unlisted partners.

## Co-ownership and templates (Phase 4)
- Co-ownership topics are group data under member RLS; the database checks that a topic's owner is an active member of
  the same group. Audit events name the topic, never the notes or wording.
- Agreements: a member can insert, change or delete only their own row, and the database accepts an agreement only if
  its hash matches the current wording. Former members' agreements are not shown.
- `legal_templates`: staff-only writes; members can read approved rows only, and the server returns none while
  `FLAG_LEGAL_TEMPLATES` is off.

## Ledger and deed shares (Phase 5)
- `ledger_entries`, `ledger_splits`, `deed_records`, `deed_shares`: the app role has SELECT only, under member RLS.
  Writes go through `app_record_ledger_entry()` and `app_record_deed()` (SECURITY DEFINER), which check active
  membership, that every person named has been in the group, split totals or share totals, dates, and that a
  correction targets the current version in the same group. A BEFORE UPDATE trigger refuses updates even for the table
  owner. Nobody has DELETE.
- Idempotency: every ledger and deed write carries a key stored in `idempotency_keys`; a repeat returns the first result.
- `deed_confirmations`: members insert or delete only their own row, only for the group's current record.
- Audit events record the action and the entry or record id, never amounts, notes or deed references.
- CSV export runs the same membership checks as the pages, sends `Cache-Control: private, no-store`, prefixes cells
  that start with `= + - @` (formula injection), and is audited as `ledger.export`.

## Launch hardening (Phase 6)
- Field encryption: `member_profiles` stores contribution and monthly ranges, locality and notes only as
  AES-256-GCM ciphertext (`field_ciphertext` domain refuses anything else). The additional authenticated data is
  table, group, member and column, so a value copied to another row or column fails to decrypt. Choice fields
  (intended use, timeline, occupancy) stay plain. Range and length rules moved from database checks to
  `saveMyProfile`, which enforces them on every save. Per-field sharing is still enforced by `app_group_profiles`.
- Logging: `src/server/log.ts` keeps only allow-listed fields; `instrumentation.ts` logs uncaught errors by class,
  SQLSTATE code, route and digest, never the message (Postgres messages can quote values).
- Housekeeping: `app_housekeeping()` (SECURITY DEFINER) deletes only expired security data; the cron route needs
  `CRON_SECRET`, compared in constant time, and answers 404 otherwise.
- Rate limits added for ledger writes (120/hour), deed records (20/hour) and CSV exports (30/hour) per user.
- Request ids from clients are accepted only if short and plain (`[A-Za-z0-9._:-]{1,80}`); otherwise replaced.
- Review of the rest (16 Dec 2026): every server action re-checks the session and membership (public ones are
  sign-in and invitation preview); no raw HTML, `eval` or inline styles; strict CSP with nonces; `npm audit
  --omit=dev` reports 0 vulnerabilities; no secrets in the repository. Not done: an external penetration test.

## Authentication
- Login and session tokens: 32 random bytes; only SHA-256 hashes are stored.
- Login links: single use, 15 minutes, token in the URL fragment (not sent to servers or in Referer),
  consumed only by an explicit POST so email scanners can't use them.
- Sessions: 30 days absolute, 7 days idle; `HttpOnly`, `SameSite=Lax`, `__Host-` + `Secure` on https.
- No account enumeration: the same message whether or not the address has an account.
- Rate limits: 5 links per email per hour, 30 per IP per hour, 30 verifications per IP per 15 minutes,
  10 new groups per user per hour. Keys are HMAC-hashed before storage.

## Other controls
- CSRF: server actions only accept same-origin POSTs; cookies are `SameSite=Lax`.
- XSS: React escaping, no raw HTML, nonce-based CSP with `strict-dynamic`, `frame-ancestors 'none'`.
- Idempotency: group creation takes a per-form key; repeats return the first result.
- Audit events hold identifiers only. The app role can insert its own events but never update or delete.
- Logging: no request bodies, tokens or amounts are logged. Env validation errors name variables, never values.
