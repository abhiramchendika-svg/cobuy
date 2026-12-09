-- 0002_workspace.sql
-- Phase 2: invitations, ownership handover and member removal, private member
-- profiles with per-field sharing, and the group readiness checklist.

-- ---------------------------------------------------------------------------
-- Group size limit (pilot: 2 to 6 people)
-- ---------------------------------------------------------------------------

CREATE FUNCTION group_member_limit() RETURNS int LANGUAGE sql IMMUTABLE AS $$ SELECT 6 $$;

-- ---------------------------------------------------------------------------
-- Invitations
-- ---------------------------------------------------------------------------

CREATE TABLE invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  invited_email text CHECK (invited_email IS NULL OR (invited_email = lower(invited_email) AND length(invited_email) <= 254)),
  label text CHECK (label IS NULL OR length(label) BETWEEN 1 AND 80),
  created_by uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  accepted_by uuid REFERENCES users(id),
  accepted_at timestamptz,
  revoked_by uuid REFERENCES users(id),
  revoked_at timestamptz
);
CREATE INDEX invitations_group_idx ON invitations (group_id, created_at DESC);

ALTER TABLE invitations ENABLE ROW LEVEL SECURITY;
CREATE POLICY invitations_select ON invitations FOR SELECT TO cobuy_app
  USING (is_active_member(group_id));
-- token_hash is deliberately not granted: even members never read it.
GRANT SELECT (id, group_id, invited_email, label, created_by, created_at, expires_at,
              accepted_by, accepted_at, revoked_by, revoked_at) ON invitations TO cobuy_app;

CREATE FUNCTION pending_invitation_count(p_group_id uuid) RETURNS int
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::int FROM invitations
  WHERE group_id = p_group_id AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now()
$$;

CREATE FUNCTION active_member_count(p_group_id uuid) RETURNS int
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::int FROM memberships WHERE group_id = p_group_id AND status = 'active'
$$;

-- Owners create single-use invitations that expire after p_ttl_seconds (max 7 days).
CREATE FUNCTION app_create_invitation(
  p_group_id uuid, p_token_hash text, p_invited_email text, p_label text,
  p_ttl_seconds int, p_idempotency_key text
) RETURNS TABLE (invitation_id uuid, is_new boolean)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := app_current_user_id();
  v_id uuid;
  v_existing jsonb;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'not signed in'; END IF;
  IF NOT is_group_owner(p_group_id) THEN RAISE EXCEPTION 'not an owner'; END IF;
  IF p_ttl_seconds < 3600 OR p_ttl_seconds > 7 * 24 * 3600 THEN RAISE EXCEPTION 'invalid invitation lifetime'; END IF;

  INSERT INTO idempotency_keys (user_id, key, action) VALUES (v_user, p_idempotency_key, 'invitation.create')
  ON CONFLICT (user_id, key) DO NOTHING;
  IF NOT FOUND THEN
    SELECT result INTO v_existing FROM idempotency_keys
    WHERE user_id = v_user AND key = p_idempotency_key AND action = 'invitation.create';
    IF v_existing IS NULL THEN RAISE EXCEPTION 'idempotency key already used'; END IF;
    RETURN QUERY SELECT (v_existing ->> 'invitation_id')::uuid, false;
    RETURN;
  END IF;

  PERFORM 1 FROM groups WHERE id = p_group_id FOR UPDATE;
  IF active_member_count(p_group_id) + pending_invitation_count(p_group_id) >= group_member_limit() THEN
    RAISE EXCEPTION 'group is full';
  END IF;

  INSERT INTO invitations (group_id, token_hash, invited_email, label, created_by, expires_at)
  VALUES (p_group_id, p_token_hash, nullif(lower(btrim(p_invited_email)), ''), nullif(btrim(p_label), ''),
          v_user, now() + make_interval(secs => p_ttl_seconds))
  RETURNING id INTO v_id;
  INSERT INTO audit_events (actor_id, group_id, action, target_type, target_id)
  VALUES (v_user, p_group_id, 'invitation.create', 'invitation', v_id::text);
  UPDATE idempotency_keys SET result = jsonb_build_object('invitation_id', v_id)
  WHERE user_id = v_user AND key = p_idempotency_key;
  UPDATE groups SET last_activity_at = now() WHERE id = p_group_id;
  RETURN QUERY SELECT v_id, true;
END $$;

CREATE FUNCTION app_revoke_invitation(p_invitation_id uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := app_current_user_id();
  v_group uuid;
BEGIN
  SELECT group_id INTO v_group FROM invitations WHERE id = p_invitation_id FOR UPDATE;
  IF v_group IS NULL OR NOT is_group_owner(v_group) THEN RAISE EXCEPTION 'not found'; END IF;
  UPDATE invitations SET revoked_at = now(), revoked_by = v_user
  WHERE id = p_invitation_id AND accepted_at IS NULL AND revoked_at IS NULL;
  IF FOUND THEN
    INSERT INTO audit_events (actor_id, group_id, action, target_type, target_id)
    VALUES (v_user, v_group, 'invitation.revoke', 'invitation', p_invitation_id::text);
  END IF;
END $$;

-- What an invitee may see before accepting: group name, city, inviter's name and status.
-- Possession of the token is the credential; the caller must also be signed in.
CREATE FUNCTION app_preview_invitation(p_token_hash text)
RETURNS TABLE (group_name text, city text, state_name text, inviter_name text, status text,
               expires_at timestamptz, email_restricted boolean, already_member boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := app_current_user_id();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'not signed in'; END IF;
  RETURN QUERY
  SELECT g.name, m.city, m.state_name, u.display_name,
         CASE
           WHEN i.revoked_at IS NOT NULL THEN 'revoked'
           WHEN i.accepted_at IS NOT NULL THEN 'used'
           WHEN i.expires_at <= now() THEN 'expired'
           WHEN g.status <> 'active' THEN 'unavailable'
           WHEN i.invited_email IS NOT NULL
                AND i.invited_email <> (SELECT email FROM users WHERE id = v_user) THEN 'wrong_account'
           ELSE 'valid'
         END,
         i.expires_at,
         i.invited_email IS NOT NULL,
         EXISTS (SELECT 1 FROM memberships x WHERE x.group_id = g.id AND x.user_id = v_user AND x.status = 'active')
  FROM invitations i
  JOIN groups g ON g.id = i.group_id
  JOIN markets m ON m.id = g.market_id
  LEFT JOIN users u ON u.id = i.created_by
  WHERE i.token_hash = p_token_hash;
END $$;

-- Accepts an invitation once. Records the group-level consent in the same transaction.
-- Returns the group id. A former member who left or was removed may rejoin with a new invitation.
CREATE FUNCTION app_accept_invitation(p_token_hash text, p_consent_purpose text, p_consent_version text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := app_current_user_id();
  v_inv invitations%ROWTYPE;
  v_email text;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'not signed in'; END IF;
  SELECT * INTO v_inv FROM invitations WHERE token_hash = p_token_hash FOR UPDATE;
  IF v_inv.id IS NULL OR v_inv.revoked_at IS NOT NULL OR v_inv.accepted_at IS NOT NULL OR v_inv.expires_at <= now() THEN
    RAISE EXCEPTION 'invitation not valid';
  END IF;
  SELECT email INTO v_email FROM users WHERE id = v_user;
  IF v_inv.invited_email IS NOT NULL AND v_inv.invited_email <> v_email THEN
    RAISE EXCEPTION 'invitation is for another email address';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM groups WHERE id = v_inv.group_id AND status = 'active') THEN
    RAISE EXCEPTION 'invitation not valid';
  END IF;
  IF EXISTS (SELECT 1 FROM memberships WHERE group_id = v_inv.group_id AND user_id = v_user AND status = 'active') THEN
    RAISE EXCEPTION 'already a member';
  END IF;
  PERFORM 1 FROM groups WHERE id = v_inv.group_id FOR UPDATE;
  IF active_member_count(v_inv.group_id) >= group_member_limit() THEN
    RAISE EXCEPTION 'group is full';
  END IF;

  INSERT INTO memberships (group_id, user_id, role, status, joined_at, left_at)
  VALUES (v_inv.group_id, v_user, 'member', 'active', now(), NULL)
  ON CONFLICT (group_id, user_id) DO UPDATE
    SET role = 'member', status = 'active', joined_at = now(), left_at = NULL;
  UPDATE invitations SET accepted_at = now(), accepted_by = v_user WHERE id = v_inv.id;
  INSERT INTO consents (user_id, group_id, purpose, notice_version)
  VALUES (v_user, v_inv.group_id, p_consent_purpose, p_consent_version);
  INSERT INTO audit_events (actor_id, group_id, action, target_type, target_id)
  VALUES (v_user, v_inv.group_id, 'invitation.accept', 'invitation', v_inv.id::text),
         (v_user, v_inv.group_id, 'consent.grant', 'consent', p_consent_purpose);
  UPDATE groups SET last_activity_at = now() WHERE id = v_inv.group_id;
  RETURN v_inv.group_id;
END $$;

-- ---------------------------------------------------------------------------
-- Roles: owners may make another active member an owner, step down while
-- another owner remains, or remove a member. Owners cannot be removed directly.
-- ---------------------------------------------------------------------------

CREATE FUNCTION app_set_member_role(p_group_id uuid, p_user_id uuid, p_role text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := app_current_user_id();
  v_current text;
BEGIN
  IF p_role NOT IN ('owner', 'member') THEN RAISE EXCEPTION 'invalid role'; END IF;
  IF NOT is_group_owner(p_group_id) THEN RAISE EXCEPTION 'not an owner'; END IF;
  PERFORM 1 FROM groups WHERE id = p_group_id FOR UPDATE;
  SELECT role INTO v_current FROM memberships
  WHERE group_id = p_group_id AND user_id = p_user_id AND status = 'active';
  IF v_current IS NULL THEN RAISE EXCEPTION 'not a member'; END IF;
  IF v_current = p_role THEN RETURN; END IF;
  IF p_role = 'member' AND (SELECT count(*) FROM memberships WHERE group_id = p_group_id
                            AND role = 'owner' AND status = 'active') <= 1 THEN
    RAISE EXCEPTION 'last owner';
  END IF;
  UPDATE memberships SET role = p_role WHERE group_id = p_group_id AND user_id = p_user_id;
  INSERT INTO audit_events (actor_id, group_id, action, target_type, target_id)
  VALUES (v_user, p_group_id, CASE WHEN p_role = 'owner' THEN 'member.make_owner' ELSE 'member.make_member' END,
          'membership', p_user_id::text);
END $$;

CREATE FUNCTION app_remove_member(p_group_id uuid, p_user_id uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := app_current_user_id();
  v_role text;
BEGIN
  IF NOT is_group_owner(p_group_id) THEN RAISE EXCEPTION 'not an owner'; END IF;
  IF p_user_id = v_user THEN RAISE EXCEPTION 'use leave instead'; END IF;
  SELECT role INTO v_role FROM memberships
  WHERE group_id = p_group_id AND user_id = p_user_id AND status = 'active' FOR UPDATE;
  IF v_role IS NULL THEN RAISE EXCEPTION 'not a member'; END IF;
  IF v_role = 'owner' THEN RAISE EXCEPTION 'cannot remove an owner'; END IF;
  UPDATE memberships SET status = 'removed', left_at = now()
  WHERE group_id = p_group_id AND user_id = p_user_id;
  INSERT INTO audit_events (actor_id, group_id, action, target_type, target_id)
  VALUES (v_user, p_group_id, 'member.remove', 'membership', p_user_id::text);
END $$;

-- ---------------------------------------------------------------------------
-- Member profiles: private by default. The base table is readable only by the
-- member who wrote it; groups see shared fields through app_group_profiles().
-- ---------------------------------------------------------------------------

CREATE TABLE member_profiles (
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  intended_use text CHECK (intended_use IN ('primary_residence', 'multi_family', 'other')),
  intended_use_note text CHECK (length(intended_use_note) <= 200),
  target_locality text CHECK (length(target_locality) <= 120),
  timeline text CHECK (timeline IN ('within_6_months', '6_to_12_months', '1_to_2_years', 'over_2_years', 'undecided')),
  contribution_min_paise bigint CHECK (contribution_min_paise >= 0),
  contribution_max_paise bigint CHECK (contribution_max_paise >= 0),
  monthly_min_paise bigint CHECK (monthly_min_paise >= 0),
  monthly_max_paise bigint CHECK (monthly_max_paise >= 0),
  occupancy_plan text CHECK (occupancy_plan IN ('will_live_there', 'may_live_there', 'will_not_live_there', 'undecided')),
  constraints_note text CHECK (length(constraints_note) <= 500),
  share_approach_note text CHECK (length(share_approach_note) <= 500),
  shared_fields text[] NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id),
  CHECK (contribution_min_paise IS NULL OR contribution_max_paise IS NULL OR contribution_min_paise <= contribution_max_paise),
  CHECK (monthly_min_paise IS NULL OR monthly_max_paise IS NULL OR monthly_min_paise <= monthly_max_paise),
  CHECK (shared_fields <@ ARRAY['intended_use', 'target_locality', 'timeline', 'contribution_range',
                                'monthly_range', 'occupancy_plan', 'constraints_note', 'share_approach_note']::text[])
);

ALTER TABLE member_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY profiles_own_select ON member_profiles FOR SELECT TO cobuy_app
  USING (user_id = app_current_user_id() AND is_active_member(group_id));
CREATE POLICY profiles_own_insert ON member_profiles FOR INSERT TO cobuy_app
  WITH CHECK (user_id = app_current_user_id() AND is_active_member(group_id));
CREATE POLICY profiles_own_update ON member_profiles FOR UPDATE TO cobuy_app
  USING (user_id = app_current_user_id() AND is_active_member(group_id))
  WITH CHECK (user_id = app_current_user_id() AND is_active_member(group_id));
GRANT SELECT, INSERT, UPDATE ON member_profiles TO cobuy_app;

-- Every active member's profile as the caller's group may see it: fields the owner
-- has not shared come back NULL. The caller's own row is returned in full.
CREATE FUNCTION app_group_profiles(p_group_id uuid)
RETURNS TABLE (user_id uuid, display_name text, is_you boolean, has_profile boolean,
               intended_use text, intended_use_note text, target_locality text, timeline text,
               contribution_min_paise bigint, contribution_max_paise bigint,
               monthly_min_paise bigint, monthly_max_paise bigint,
               occupancy_plan text, constraints_note text, share_approach_note text,
               shared_fields text[], updated_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := app_current_user_id();
BEGIN
  IF NOT is_active_member(p_group_id) THEN RETURN; END IF;
  RETURN QUERY
  SELECT ms.user_id, u.display_name, ms.user_id = v_user, p.user_id IS NOT NULL,
    CASE WHEN ms.user_id = v_user OR 'intended_use' = ANY(p.shared_fields) THEN p.intended_use END,
    CASE WHEN ms.user_id = v_user OR 'intended_use' = ANY(p.shared_fields) THEN p.intended_use_note END,
    CASE WHEN ms.user_id = v_user OR 'target_locality' = ANY(p.shared_fields) THEN p.target_locality END,
    CASE WHEN ms.user_id = v_user OR 'timeline' = ANY(p.shared_fields) THEN p.timeline END,
    CASE WHEN ms.user_id = v_user OR 'contribution_range' = ANY(p.shared_fields) THEN p.contribution_min_paise END,
    CASE WHEN ms.user_id = v_user OR 'contribution_range' = ANY(p.shared_fields) THEN p.contribution_max_paise END,
    CASE WHEN ms.user_id = v_user OR 'monthly_range' = ANY(p.shared_fields) THEN p.monthly_min_paise END,
    CASE WHEN ms.user_id = v_user OR 'monthly_range' = ANY(p.shared_fields) THEN p.monthly_max_paise END,
    CASE WHEN ms.user_id = v_user OR 'occupancy_plan' = ANY(p.shared_fields) THEN p.occupancy_plan END,
    CASE WHEN ms.user_id = v_user OR 'constraints_note' = ANY(p.shared_fields) THEN p.constraints_note END,
    CASE WHEN ms.user_id = v_user OR 'share_approach_note' = ANY(p.shared_fields) THEN p.share_approach_note END,
    COALESCE(p.shared_fields, '{}'::text[]),
    p.updated_at
  FROM memberships ms
  JOIN users u ON u.id = ms.user_id
  LEFT JOIN member_profiles p ON p.group_id = ms.group_id AND p.user_id = ms.user_id
  WHERE ms.group_id = p_group_id AND ms.status = 'active'
  ORDER BY ms.user_id = v_user DESC, ms.joined_at;
END $$;

-- ---------------------------------------------------------------------------
-- Readiness checklist: item definitions live in code; rows hold each group's state.
-- ---------------------------------------------------------------------------

CREATE TABLE checklist_states (
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  item_key text NOT NULL CHECK (item_key ~ '^[a-z_]{3,64}$'),
  status text NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'discussing', 'agreed', 'not_applicable')),
  note text CHECK (length(note) <= 1000),
  updated_by uuid NOT NULL REFERENCES users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, item_key)
);

ALTER TABLE checklist_states ENABLE ROW LEVEL SECURITY;
CREATE POLICY checklist_select ON checklist_states FOR SELECT TO cobuy_app
  USING (is_active_member(group_id));
CREATE POLICY checklist_insert ON checklist_states FOR INSERT TO cobuy_app
  WITH CHECK (is_active_member(group_id) AND updated_by = app_current_user_id());
CREATE POLICY checklist_update ON checklist_states FOR UPDATE TO cobuy_app
  USING (is_active_member(group_id))
  WITH CHECK (is_active_member(group_id) AND updated_by = app_current_user_id());
GRANT SELECT, INSERT, UPDATE ON checklist_states TO cobuy_app;

REVOKE ALL ON FUNCTION group_member_limit(), pending_invitation_count(uuid), active_member_count(uuid),
  app_create_invitation(uuid, text, text, text, int, text), app_revoke_invitation(uuid),
  app_preview_invitation(text), app_accept_invitation(text, text, text),
  app_set_member_role(uuid, uuid, text), app_remove_member(uuid, uuid), app_group_profiles(uuid)
FROM PUBLIC;
GRANT EXECUTE ON FUNCTION group_member_limit(),
  app_create_invitation(uuid, text, text, text, int, text), app_revoke_invitation(uuid),
  app_preview_invitation(text), app_accept_invitation(text, text, text),
  app_set_member_role(uuid, uuid, text), app_remove_member(uuid, uuid), app_group_profiles(uuid)
TO cobuy_app;
