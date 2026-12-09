# Security model (Phase 1)

## Authorization
- The app connects as `cobuy_app`: owns nothing, `NOBYPASSRLS`, no `DELETE` on any table, no access at all
  to `login_tokens`, `sessions`, `rate_limit_hits` or `schema_migrations`.
- Each request resolves the session cookie via `auth_session_user()`, then runs queries in
  `withUser(userId)`, which sets `app.user_id` for the transaction. RLS policies check it.
- Group pages return the same 404 for "does not exist" and "not a member".
- Server actions re-check the session themselves; page checks are not relied on.
- Writes that need several rows or cross-table checks (create group, leave group, sign in) are
  `SECURITY DEFINER` SQL functions with their own checks.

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
