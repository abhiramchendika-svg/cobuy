-- 0008_housekeeping.sql
-- Phase 6: routine clean-up of short-lived security data. Runs daily from the cron route.
-- Removes only expired sign-in links, expired or revoked sessions, old rate-limit hits and old
-- idempotency keys. It never touches group, ledger, deed, consent or audit data: retention for
-- those waits for counsel (launch checklist item 2).

CREATE FUNCTION app_housekeeping() RETURNS TABLE (login_tokens int, sessions int, rate_limit_hits int, idempotency_keys int)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_tokens int;
  v_sessions int;
  v_hits int;
  v_keys int;
BEGIN
  DELETE FROM login_tokens t WHERE t.expires_at < now() - interval '1 day';
  GET DIAGNOSTICS v_tokens = ROW_COUNT;
  DELETE FROM sessions s WHERE s.expires_at < now() - interval '7 days' OR s.revoked_at < now() - interval '7 days';
  GET DIAGNOSTICS v_sessions = ROW_COUNT;
  -- The longest rate-limit window is one hour.
  DELETE FROM rate_limit_hits h WHERE h.hit_at < now() - interval '2 days';
  GET DIAGNOSTICS v_hits = ROW_COUNT;
  -- Ledger rows keep their own unique (author, key), so an old key replayed later is refused, not duplicated.
  DELETE FROM idempotency_keys k WHERE k.created_at < now() - interval '30 days';
  GET DIAGNOSTICS v_keys = ROW_COUNT;
  INSERT INTO audit_events (action, target_type) VALUES ('system.housekeeping', 'system');
  RETURN QUERY SELECT v_tokens, v_sessions, v_hits, v_keys;
END $$;

REVOKE ALL ON FUNCTION app_housekeeping() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_housekeeping() TO cobuy_app;
