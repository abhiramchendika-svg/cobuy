-- 0001_foundation.sql
-- Phase 1 foundation: users and sessions, markets, groups, memberships, consents,
-- audit events, idempotency keys and rate limiting.
--
-- Security model
--   * Migrations run as the schema owner (cobuy_owner).
--   * The application connects as cobuy_app, which owns nothing and cannot bypass RLS.
--   * Each request runs in a transaction with `app.user_id` set by the server after it
--     has resolved the session cookie. Every group-scoped policy checks that value.
--   * Auth tables (login tokens, sessions, rate limits) have NO grants to cobuy_app.
--     They are reachable only through the SECURITY DEFINER functions below, which
--     expose the minimum needed (for example, a session hash maps to a user id).
--   * RLS is not FORCEd: the owner role is used only by migrations and the
--     SECURITY DEFINER functions, which do their own checks.

-- ---------------------------------------------------------------------------
-- Request context
-- ---------------------------------------------------------------------------

CREATE FUNCTION app_current_user_id() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.user_id', true), '')::uuid
$$;

-- ---------------------------------------------------------------------------
-- Users and authentication
-- ---------------------------------------------------------------------------

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(email) AND length(email) BETWEEN 3 AND 254),
  display_name text CHECK (display_name IS NULL OR length(display_name) BETWEEN 1 AND 80),
  locale text NOT NULL DEFAULT 'en-IN',
  created_at timestamptz NOT NULL DEFAULT now(),
  deletion_requested_at timestamptz
);

CREATE TABLE login_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL CHECK (email = lower(email)),
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_tokens_expires_idx ON login_tokens (expires_at);

CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

CREATE TABLE rate_limit_hits (
  bucket text NOT NULL,
  hit_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX rate_limit_hits_bucket_idx ON rate_limit_hits (bucket, hit_at);

-- ---------------------------------------------------------------------------
-- Markets (jurisdiction is data, never hard-coded)
-- ---------------------------------------------------------------------------

CREATE TABLE markets (
  id text PRIMARY KEY,                       -- e.g. 'in-tg-hyderabad'
  country_code text NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  state_code text NOT NULL,                  -- e.g. 'TG'
  state_name text NOT NULL,
  city text NOT NULL,
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  timezone text NOT NULL,
  locale text NOT NULL,
  active boolean NOT NULL DEFAULT false
);

INSERT INTO markets (id, country_code, state_code, state_name, city, currency, timezone, locale, active)
VALUES ('in-tg-hyderabad', 'IN', 'TG', 'Telangana', 'Hyderabad', 'INR', 'Asia/Kolkata', 'en-IN', true);

-- ---------------------------------------------------------------------------
-- Groups and memberships
-- ---------------------------------------------------------------------------

CREATE TABLE groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  market_id text NOT NULL REFERENCES markets(id),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived', 'deletion_pending')),
  created_by uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_activity_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE memberships (
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner', 'member')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'left', 'removed')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz,
  PRIMARY KEY (group_id, user_id)
);
CREATE INDEX memberships_user_idx ON memberships (user_id) WHERE status = 'active';

-- Membership helpers run as the owner so the memberships policy does not recurse.
CREATE FUNCTION is_active_member(p_group_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM memberships
    WHERE group_id = p_group_id AND user_id = app_current_user_id() AND status = 'active'
  )
$$;

CREATE FUNCTION is_group_owner(p_group_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM memberships
    WHERE group_id = p_group_id AND user_id = app_current_user_id()
      AND status = 'active' AND role = 'owner'
  )
$$;

CREATE FUNCTION shares_active_group_with(p_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM memberships mine
    JOIN memberships theirs ON theirs.group_id = mine.group_id
    WHERE mine.user_id = app_current_user_id() AND mine.status = 'active'
      AND theirs.user_id = p_user_id AND theirs.status = 'active'
  )
$$;

-- ---------------------------------------------------------------------------
-- Consents: one row per grant; withdrawal sets withdrawn_at, rows are never deleted.
-- ---------------------------------------------------------------------------

CREATE TABLE consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  group_id uuid REFERENCES groups(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose ~ '^[a-z_]{3,64}$'),
  notice_version text NOT NULL CHECK (length(notice_version) BETWEEN 1 AND 40),
  granted_at timestamptz NOT NULL DEFAULT now(),
  withdrawn_at timestamptz
);
CREATE INDEX consents_user_idx ON consents (user_id, purpose);

-- ---------------------------------------------------------------------------
-- Audit events: append-only. Payloads hold identifiers only, never amounts,
-- notes, document contents or tokens.
-- ---------------------------------------------------------------------------

CREATE TABLE audit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  group_id uuid REFERENCES groups(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action ~ '^[a-z_.]{3,64}$'),
  target_type text CHECK (target_type IS NULL OR target_type ~ '^[a-z_]{2,40}$'),
  target_id text CHECK (target_id IS NULL OR length(target_id) <= 80),
  request_id text CHECK (request_id IS NULL OR length(request_id) <= 80),
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_events_group_idx ON audit_events (group_id, at DESC);
CREATE INDEX audit_events_actor_idx ON audit_events (actor_id, at DESC);

-- ---------------------------------------------------------------------------
-- Idempotency keys: a repeated submission returns the first result.
-- ---------------------------------------------------------------------------

CREATE TABLE idempotency_keys (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key text NOT NULL CHECK (length(key) BETWEEN 16 AND 80),
  action text NOT NULL,
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE markets ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE login_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_limit_hits ENABLE ROW LEVEL SECURITY;

CREATE POLICY users_select ON users FOR SELECT TO cobuy_app
  USING (id = app_current_user_id() OR shares_active_group_with(id));
CREATE POLICY users_update_self ON users FOR UPDATE TO cobuy_app
  USING (id = app_current_user_id()) WITH CHECK (id = app_current_user_id());

CREATE POLICY markets_select ON markets FOR SELECT TO cobuy_app
  USING (app_current_user_id() IS NOT NULL);

CREATE POLICY groups_select ON groups FOR SELECT TO cobuy_app
  USING (is_active_member(id));
CREATE POLICY groups_update_owner ON groups FOR UPDATE TO cobuy_app
  USING (is_group_owner(id)) WITH CHECK (is_group_owner(id));

CREATE POLICY memberships_select ON memberships FOR SELECT TO cobuy_app
  USING (is_active_member(group_id));

CREATE POLICY consents_select_own ON consents FOR SELECT TO cobuy_app
  USING (user_id = app_current_user_id());
CREATE POLICY consents_insert_own ON consents FOR INSERT TO cobuy_app
  WITH CHECK (user_id = app_current_user_id() AND (group_id IS NULL OR is_active_member(group_id)));
CREATE POLICY consents_withdraw_own ON consents FOR UPDATE TO cobuy_app
  USING (user_id = app_current_user_id() AND withdrawn_at IS NULL)
  WITH CHECK (user_id = app_current_user_id());

CREATE POLICY audit_select ON audit_events FOR SELECT TO cobuy_app
  USING (actor_id = app_current_user_id() OR (group_id IS NOT NULL AND is_active_member(group_id)));
CREATE POLICY audit_insert ON audit_events FOR INSERT TO cobuy_app
  WITH CHECK (actor_id = app_current_user_id() AND (group_id IS NULL OR is_active_member(group_id)));

CREATE POLICY idempotency_own ON idempotency_keys FOR ALL TO cobuy_app
  USING (user_id = app_current_user_id()) WITH CHECK (user_id = app_current_user_id());

-- ---------------------------------------------------------------------------
-- Grants (least privilege). No DELETE anywhere; no grants on auth tables.
-- ---------------------------------------------------------------------------

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
GRANT SELECT ON users, markets, groups, memberships, consents, audit_events TO cobuy_app;
GRANT UPDATE (display_name, locale, deletion_requested_at) ON users TO cobuy_app;
GRANT UPDATE (name, last_activity_at) ON groups TO cobuy_app;
GRANT INSERT (user_id, group_id, purpose, notice_version) ON consents TO cobuy_app;
GRANT UPDATE (withdrawn_at) ON consents TO cobuy_app;
GRANT INSERT (actor_id, group_id, action, target_type, target_id, request_id) ON audit_events TO cobuy_app;
GRANT SELECT, INSERT, UPDATE ON idempotency_keys TO cobuy_app;

-- ---------------------------------------------------------------------------
-- Auth functions (SECURITY DEFINER; the only path to auth tables)
-- ---------------------------------------------------------------------------

-- Fixed-window rate limit. Returns true if the hit is allowed (and records it).
CREATE FUNCTION rate_limit_hit(p_bucket text, p_window_seconds int, p_max int) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_count int;
BEGIN
  IF length(p_bucket) > 200 OR p_window_seconds < 1 OR p_max < 1 THEN
    RAISE EXCEPTION 'invalid rate limit arguments';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext(p_bucket));
  DELETE FROM rate_limit_hits WHERE bucket = p_bucket AND hit_at < now() - make_interval(secs => p_window_seconds);
  SELECT count(*) INTO v_count FROM rate_limit_hits WHERE bucket = p_bucket;
  IF v_count >= p_max THEN
    RETURN false;
  END IF;
  INSERT INTO rate_limit_hits (bucket) VALUES (p_bucket);
  RETURN true;
END $$;

CREATE FUNCTION auth_create_login_token(p_email text, p_token_hash text, p_ttl_seconds int) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_ttl_seconds < 60 OR p_ttl_seconds > 3600 THEN
    RAISE EXCEPTION 'invalid token lifetime';
  END IF;
  INSERT INTO login_tokens (email, token_hash, expires_at)
  VALUES (lower(btrim(p_email)), p_token_hash, now() + make_interval(secs => p_ttl_seconds));
END $$;

-- Signs in: consumes a login token exactly once, creates the user on first sign-in,
-- and creates a session in the same transaction. Returns the user id, or NULL for an
-- unknown, expired or already-used token. There is deliberately no function that creates
-- a session for an arbitrary user id.
CREATE FUNCTION auth_sign_in(p_login_token_hash text, p_session_token_hash text, p_session_ttl_seconds int) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_email text;
  v_user_id uuid;
BEGIN
  IF p_session_ttl_seconds < 60 OR p_session_ttl_seconds > 60 * 60 * 24 * 30 THEN
    RAISE EXCEPTION 'invalid session lifetime';
  END IF;
  UPDATE login_tokens SET used_at = now()
  WHERE token_hash = p_login_token_hash AND used_at IS NULL AND expires_at > now()
  RETURNING email INTO v_email;
  IF v_email IS NULL THEN
    RETURN NULL;
  END IF;
  INSERT INTO users (email) VALUES (v_email)
  ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
  RETURNING id INTO v_user_id;
  INSERT INTO sessions (user_id, token_hash, expires_at)
  VALUES (v_user_id, p_session_token_hash, now() + make_interval(secs => p_session_ttl_seconds));
  INSERT INTO audit_events (actor_id, action, target_type, target_id)
  VALUES (v_user_id, 'auth.sign_in', 'user', v_user_id::text);
  RETURN v_user_id;
END $$;

-- Resolves a session token hash to a user id. Sessions idle for more than 7 days expire.
CREATE FUNCTION auth_session_user(p_token_hash text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user_id uuid;
BEGIN
  UPDATE sessions SET last_seen_at = now()
  WHERE token_hash = p_token_hash AND revoked_at IS NULL
    AND expires_at > now() AND last_seen_at > now() - interval '7 days'
  RETURNING user_id INTO v_user_id;
  RETURN v_user_id;
END $$;

CREATE FUNCTION auth_revoke_session(p_token_hash text) RETURNS void
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public AS $$
  UPDATE sessions SET revoked_at = now() WHERE token_hash = p_token_hash AND revoked_at IS NULL
$$;

-- Signs the current user out everywhere. Requires app.user_id.
CREATE FUNCTION auth_revoke_all_sessions() RETURNS int
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_count int;
BEGIN
  IF app_current_user_id() IS NULL THEN
    RAISE EXCEPTION 'not signed in';
  END IF;
  UPDATE sessions SET revoked_at = now() WHERE user_id = app_current_user_id() AND revoked_at IS NULL;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  INSERT INTO audit_events (actor_id, action, target_type, target_id)
  VALUES (app_current_user_id(), 'auth.sign_out_everywhere', 'user', app_current_user_id()::text);
  RETURN v_count;
END $$;

-- ---------------------------------------------------------------------------
-- Group functions (SECURITY DEFINER; they check the caller themselves)
-- ---------------------------------------------------------------------------

-- Creates a group with the caller as owner. A repeated idempotency key returns the first group.
CREATE FUNCTION app_create_group(p_name text, p_market_id text, p_idempotency_key text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := app_current_user_id();
  v_group_id uuid;
  v_existing jsonb;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not signed in';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM markets WHERE id = p_market_id AND active) THEN
    RAISE EXCEPTION 'market not available';
  END IF;

  INSERT INTO idempotency_keys (user_id, key, action) VALUES (v_user, p_idempotency_key, 'group.create')
  ON CONFLICT (user_id, key) DO NOTHING;
  IF NOT FOUND THEN
    SELECT result INTO v_existing FROM idempotency_keys
    WHERE user_id = v_user AND key = p_idempotency_key AND action = 'group.create';
    IF v_existing IS NULL THEN
      RAISE EXCEPTION 'idempotency key already used for another action or still in progress';
    END IF;
    RETURN (v_existing ->> 'group_id')::uuid;
  END IF;

  INSERT INTO groups (name, market_id, created_by) VALUES (btrim(p_name), p_market_id, v_user)
  RETURNING id INTO v_group_id;
  INSERT INTO memberships (group_id, user_id, role) VALUES (v_group_id, v_user, 'owner');
  INSERT INTO audit_events (actor_id, group_id, action, target_type, target_id)
  VALUES (v_user, v_group_id, 'group.create', 'group', v_group_id::text);
  UPDATE idempotency_keys SET result = jsonb_build_object('group_id', v_group_id)
  WHERE user_id = v_user AND key = p_idempotency_key;
  RETURN v_group_id;
END $$;

-- Leaves a group. The last active owner cannot leave while other members remain.
CREATE FUNCTION app_leave_group(p_group_id uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := app_current_user_id();
  v_role text;
BEGIN
  SELECT role INTO v_role FROM memberships
  WHERE group_id = p_group_id AND user_id = v_user AND status = 'active'
  FOR UPDATE;
  IF v_role IS NULL THEN
    RAISE EXCEPTION 'not a member';
  END IF;
  IF v_role = 'owner'
     AND NOT EXISTS (SELECT 1 FROM memberships WHERE group_id = p_group_id AND role = 'owner'
                     AND status = 'active' AND user_id <> v_user)
     AND EXISTS (SELECT 1 FROM memberships WHERE group_id = p_group_id AND status = 'active'
                 AND user_id <> v_user) THEN
    RAISE EXCEPTION 'last owner must hand over ownership before leaving';
  END IF;
  UPDATE memberships SET status = 'left', left_at = now()
  WHERE group_id = p_group_id AND user_id = v_user;
  INSERT INTO audit_events (actor_id, group_id, action, target_type, target_id)
  VALUES (v_user, p_group_id, 'group.leave', 'membership', v_user::text);
END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;
GRANT EXECUTE ON FUNCTION
  app_current_user_id(), is_active_member(uuid), is_group_owner(uuid), shares_active_group_with(uuid),
  rate_limit_hit(text, int, int),
  auth_create_login_token(text, text, int), auth_sign_in(text, text, int),
  auth_session_user(text), auth_revoke_session(text),
  auth_revoke_all_sessions(),
  app_create_group(text, text, text), app_leave_group(uuid)
TO cobuy_app;
