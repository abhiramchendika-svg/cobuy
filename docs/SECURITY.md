# Security model (Phases 1 and 2)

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
