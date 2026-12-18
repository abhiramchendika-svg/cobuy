-- 0010_guest_accounts.sql
-- Guest access (18 Dec 2026): visitors can try the app without an email address.
--
--   * A guest is a normal user row marked is_guest, with a placeholder address on the reserved
--     .invalid domain so the existing NOT NULL / UNIQUE email rules still hold and no email can
--     ever be delivered to it.
--   * Each guest may come with up to three demo people ("personas") who fill a sample group.
--     Personas point at their guest through guest_owner_id and never get a session.
--   * Like auth_sign_in, the only way to get a session is through this function; there is
--     still no function that opens a session for an arbitrary existing user.

ALTER TABLE users
  ADD COLUMN is_guest boolean NOT NULL DEFAULT false,
  ADD COLUMN guest_owner_id uuid REFERENCES users(id) ON DELETE CASCADE;

CREATE INDEX users_guest_created_idx ON users (created_at) WHERE is_guest;

CREATE FUNCTION auth_guest_sign_in(
  p_session_token_hash text,
  p_session_ttl_seconds int,
  p_persona_names text[]
) RETURNS TABLE (user_id uuid, persona_ids uuid[])
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := gen_random_uuid();
  v_personas uuid[] := '{}';
  v_persona uuid;
  v_name text;
BEGIN
  IF p_session_ttl_seconds < 60 OR p_session_ttl_seconds > 60 * 60 * 24 * 30 THEN
    RAISE EXCEPTION 'invalid session lifetime';
  END IF;
  IF coalesce(array_length(p_persona_names, 1), 0) > 3 THEN
    RAISE EXCEPTION 'too many demo people';
  END IF;
  INSERT INTO users (id, email, is_guest)
  VALUES (v_user, 'guest-' || v_user::text || '@guest.conest.invalid', true);
  FOREACH v_name IN ARRAY coalesce(p_persona_names, '{}') LOOP
    v_persona := gen_random_uuid();
    INSERT INTO users (id, email, display_name, is_guest, guest_owner_id)
    VALUES (v_persona, 'demo-' || v_persona::text || '@guest.conest.invalid', v_name, true, v_user);
    v_personas := v_personas || v_persona;
  END LOOP;
  INSERT INTO sessions (user_id, token_hash, expires_at)
  VALUES (v_user, p_session_token_hash, now() + make_interval(secs => p_session_ttl_seconds));
  INSERT INTO audit_events (actor_id, action, target_type, target_id)
  VALUES (v_user, 'auth.guest_sign_in', 'user', v_user::text);
  RETURN QUERY SELECT v_user, v_personas;
END $$;

REVOKE ALL ON FUNCTION auth_guest_sign_in(text, int, text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_guest_sign_in(text, int, text[]) TO cobuy_app;

