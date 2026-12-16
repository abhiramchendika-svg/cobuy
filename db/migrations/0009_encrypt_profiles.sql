-- 0009_encrypt_profiles.sql
-- Phase 6: members' private goal details are stored encrypted by the app (AES-256-GCM, key in
-- FIELD_ENCRYPTION_KEY, never in the database). The database holds only ciphertext for
-- contribution and monthly ranges and the free-text notes, so a copy of the database or a
-- backup doesn't reveal them. Choice fields (intended use, timeline, occupancy plan) stay plain.
--
-- Range checks (min <= max) and length limits move to the app, which already enforces them.
-- Per-field sharing is unchanged: app_group_profiles still nulls every field the owner hasn't shared.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM member_profiles
             WHERE contribution_min_paise IS NOT NULL OR contribution_max_paise IS NOT NULL
                OR monthly_min_paise IS NOT NULL OR monthly_max_paise IS NOT NULL
                OR intended_use_note IS NOT NULL OR target_locality IS NOT NULL
                OR constraints_note IS NOT NULL OR share_approach_note IS NOT NULL) THEN
    RAISE EXCEPTION 'member_profiles holds unencrypted details. No production data exists yet; reset local data with npm run db:setup:local before migrating.';
  END IF;
END $$;

DROP FUNCTION app_group_profiles(uuid);

ALTER TABLE member_profiles
  DROP COLUMN contribution_min_paise,
  DROP COLUMN contribution_max_paise,
  DROP COLUMN monthly_min_paise,
  DROP COLUMN monthly_max_paise,
  DROP COLUMN intended_use_note,
  DROP COLUMN target_locality,
  DROP COLUMN constraints_note,
  DROP COLUMN share_approach_note;

-- "v<key>.<iv>.<ciphertext>.<tag>", base64url parts.
CREATE DOMAIN field_ciphertext AS text
  CHECK (VALUE ~ '^v[0-9]{1,3}\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]*\.[A-Za-z0-9_-]{22}$' AND length(VALUE) <= 4000);

ALTER TABLE member_profiles
  ADD COLUMN contribution_min_enc field_ciphertext,
  ADD COLUMN contribution_max_enc field_ciphertext,
  ADD COLUMN monthly_min_enc field_ciphertext,
  ADD COLUMN monthly_max_enc field_ciphertext,
  ADD COLUMN intended_use_note_enc field_ciphertext,
  ADD COLUMN target_locality_enc field_ciphertext,
  ADD COLUMN constraints_note_enc field_ciphertext,
  ADD COLUMN share_approach_note_enc field_ciphertext;

CREATE FUNCTION app_group_profiles(p_group_id uuid)
RETURNS TABLE (user_id uuid, display_name text, is_you boolean, has_profile boolean,
               intended_use text, intended_use_note_enc text, target_locality_enc text, timeline text,
               contribution_min_enc text, contribution_max_enc text,
               monthly_min_enc text, monthly_max_enc text,
               occupancy_plan text, constraints_note_enc text, share_approach_note_enc text,
               shared_fields text[], updated_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := app_current_user_id();
BEGIN
  IF NOT is_active_member(p_group_id) THEN RETURN; END IF;
  RETURN QUERY
  SELECT ms.user_id, u.display_name, ms.user_id = v_user, p.user_id IS NOT NULL,
    CASE WHEN ms.user_id = v_user OR 'intended_use' = ANY(p.shared_fields) THEN p.intended_use END,
    CASE WHEN ms.user_id = v_user OR 'intended_use' = ANY(p.shared_fields) THEN p.intended_use_note_enc::text END,
    CASE WHEN ms.user_id = v_user OR 'target_locality' = ANY(p.shared_fields) THEN p.target_locality_enc::text END,
    CASE WHEN ms.user_id = v_user OR 'timeline' = ANY(p.shared_fields) THEN p.timeline END,
    CASE WHEN ms.user_id = v_user OR 'contribution_range' = ANY(p.shared_fields) THEN p.contribution_min_enc::text END,
    CASE WHEN ms.user_id = v_user OR 'contribution_range' = ANY(p.shared_fields) THEN p.contribution_max_enc::text END,
    CASE WHEN ms.user_id = v_user OR 'monthly_range' = ANY(p.shared_fields) THEN p.monthly_min_enc::text END,
    CASE WHEN ms.user_id = v_user OR 'monthly_range' = ANY(p.shared_fields) THEN p.monthly_max_enc::text END,
    CASE WHEN ms.user_id = v_user OR 'occupancy_plan' = ANY(p.shared_fields) THEN p.occupancy_plan END,
    CASE WHEN ms.user_id = v_user OR 'constraints_note' = ANY(p.shared_fields) THEN p.constraints_note_enc::text END,
    CASE WHEN ms.user_id = v_user OR 'share_approach_note' = ANY(p.shared_fields) THEN p.share_approach_note_enc::text END,
    COALESCE(p.shared_fields, '{}'::text[]),
    p.updated_at
  FROM memberships ms
  JOIN users u ON u.id = ms.user_id
  LEFT JOIN member_profiles p ON p.group_id = ms.group_id AND p.user_id = ms.user_id
  WHERE ms.group_id = p_group_id AND ms.status = 'active'
  ORDER BY ms.user_id = v_user DESC, ms.joined_at;
END $$;

REVOKE ALL ON FUNCTION app_group_profiles(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_group_profiles(uuid) TO cobuy_app;
