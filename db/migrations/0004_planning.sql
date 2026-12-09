-- 0004_planning.sql
-- Phase 3: scenario planning, lender-policy records, group lender confirmations,
-- a staff-curated partner directory and member-sent handoffs.
--
-- Access model
--   * Scenarios and lender confirmations belong to a group: every active member can read
--     them; members write them as themselves.
--   * Lender policies and partners are platform records. Any signed-in user can read active
--     or listed rows (the server additionally hides the directory while
--     FLAG_PARTNER_DIRECTORY_PUBLIC is off). Only platform admins can write them.
--   * Platform admins are listed in platform_admins, which the app role cannot read or
--     write. Admins are granted from the command line with the owner role
--     (scripts/grant-admin.ts), never from the app.
--   * A handoff is the member's own record of consent to pass a summary to a partner.
--     The app never sends it; only that member can see or withdraw it.

-- ---------------------------------------------------------------------------
-- Platform admins
-- ---------------------------------------------------------------------------
CREATE TABLE platform_admins (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  granted_at timestamptz NOT NULL DEFAULT now(),
  note text CHECK (length(note) <= 200)
);
ALTER TABLE platform_admins ENABLE ROW LEVEL SECURITY;
-- No policies and no grants: invisible to cobuy_app.

CREATE FUNCTION is_platform_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM platform_admins WHERE user_id = app_current_user_id())
$$;

-- ---------------------------------------------------------------------------
-- Scenarios
-- ---------------------------------------------------------------------------
CREATE FUNCTION scenario_limit() RETURNS int LANGUAGE sql IMMUTABLE AS $$ SELECT 20 $$;

CREATE TABLE scenarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
  created_by uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  UNIQUE (id, group_id)
);
CREATE INDEX scenarios_group_idx ON scenarios (group_id, created_at);

CREATE FUNCTION scenarios_enforce_limit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (SELECT count(*) FROM scenarios WHERE group_id = NEW.group_id AND archived_at IS NULL) >= scenario_limit() THEN
    RAISE EXCEPTION 'scenario limit reached' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER scenarios_limit BEFORE INSERT ON scenarios
  FOR EACH ROW EXECUTE FUNCTION scenarios_enforce_limit();

ALTER TABLE scenarios ENABLE ROW LEVEL SECURITY;
CREATE POLICY scenarios_select ON scenarios FOR SELECT TO cobuy_app USING (is_active_member(group_id));
CREATE POLICY scenarios_insert ON scenarios FOR INSERT TO cobuy_app
  WITH CHECK (is_active_member(group_id) AND created_by = app_current_user_id() AND updated_by = app_current_user_id());
CREATE POLICY scenarios_update ON scenarios FOR UPDATE TO cobuy_app
  USING (is_active_member(group_id))
  WITH CHECK (is_active_member(group_id) AND updated_by = app_current_user_id());
GRANT SELECT, INSERT (group_id, name, created_by, updated_by) ON scenarios TO cobuy_app;
GRANT UPDATE (name, updated_by, updated_at, archived_at) ON scenarios TO cobuy_app;

-- One row per input. Money is integer paise, the rate is percent a year, tenure is months.
CREATE TABLE scenario_inputs (
  scenario_id uuid NOT NULL,
  group_id uuid NOT NULL,
  input_key text NOT NULL CHECK (input_key IN ('price', 'down_payment', 'interest_rate', 'tenure_months',
    'one_time_costs', 'maintenance_monthly', 'property_tax_yearly', 'insurance_yearly', 'other_monthly')),
  value numeric(16, 3) NOT NULL,
  provenance text NOT NULL CHECK (provenance IN ('user', 'estimate', 'lender_confirmed')),
  source_note text CHECK (length(source_note) <= 300),
  updated_by uuid NOT NULL REFERENCES users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (scenario_id, input_key),
  FOREIGN KEY (scenario_id, group_id) REFERENCES scenarios (id, group_id) ON DELETE CASCADE,
  CHECK (provenance <> 'lender_confirmed' OR length(trim(coalesce(source_note, ''))) > 0),
  CHECK (CASE input_key
    WHEN 'interest_rate' THEN value BETWEEN 0 AND 30
    WHEN 'tenure_months' THEN value BETWEEN 1 AND 480 AND value = trunc(value)
    ELSE value BETWEEN 0 AND 1000000000000 AND value = trunc(value)
  END)
);

ALTER TABLE scenario_inputs ENABLE ROW LEVEL SECURITY;
CREATE POLICY scenario_inputs_select ON scenario_inputs FOR SELECT TO cobuy_app USING (is_active_member(group_id));
CREATE POLICY scenario_inputs_insert ON scenario_inputs FOR INSERT TO cobuy_app
  WITH CHECK (is_active_member(group_id) AND updated_by = app_current_user_id());
CREATE POLICY scenario_inputs_update ON scenario_inputs FOR UPDATE TO cobuy_app
  USING (is_active_member(group_id))
  WITH CHECK (is_active_member(group_id) AND updated_by = app_current_user_id());
-- Clearing an optional input needs DELETE; it is limited to the caller's groups by RLS.
CREATE POLICY scenario_inputs_delete ON scenario_inputs FOR DELETE TO cobuy_app USING (is_active_member(group_id));
GRANT SELECT, INSERT, UPDATE, DELETE ON scenario_inputs TO cobuy_app;

-- ---------------------------------------------------------------------------
-- Lender policies (platform records, always attributed and dated)
-- ---------------------------------------------------------------------------
CREATE TABLE lender_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lender_name text NOT NULL CHECK (length(trim(lender_name)) BETWEEN 1 AND 80),
  product text NOT NULL CHECK (length(trim(product)) BETWEEN 1 AND 160),
  -- NULL means the lender publishes the rule without limiting it to a market.
  market_id text REFERENCES markets(id),
  topic text NOT NULL CHECK (topic IN ('co_owners', 'co_applicants', 'joint_income', 'other')),
  rule_text text NOT NULL CHECK (length(trim(rule_text)) BETWEEN 1 AND 800),
  source_title text NOT NULL CHECK (length(trim(source_title)) BETWEEN 1 AND 200),
  source_url text NOT NULL CHECK (source_url ~ '^https://[^\s<>"]+$' AND length(source_url) <= 500),
  verified_on date NOT NULL,
  scope text NOT NULL CHECK (scope IN ('published', 'case_confirmed')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'retired')),
  updated_by uuid REFERENCES users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE lender_policies ENABLE ROW LEVEL SECURITY;
CREATE POLICY lender_policies_select ON lender_policies FOR SELECT TO cobuy_app
  USING ((status = 'active' AND app_current_user_id() IS NOT NULL) OR is_platform_admin());
CREATE POLICY lender_policies_insert ON lender_policies FOR INSERT TO cobuy_app
  WITH CHECK (is_platform_admin() AND updated_by = app_current_user_id());
CREATE POLICY lender_policies_update ON lender_policies FOR UPDATE TO cobuy_app
  USING (is_platform_admin()) WITH CHECK (is_platform_admin() AND updated_by = app_current_user_id());
GRANT SELECT, INSERT, UPDATE ON lender_policies TO cobuy_app;

-- ---------------------------------------------------------------------------
-- Lender confirmations (the group's own notes of what a lender told them)
-- ---------------------------------------------------------------------------
CREATE TABLE lender_confirmations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  lender_name text NOT NULL CHECK (length(trim(lender_name)) BETWEEN 1 AND 80),
  product text CHECK (length(product) <= 120),
  what_confirmed text NOT NULL CHECK (length(trim(what_confirmed)) BETWEEN 1 AND 600),
  how text NOT NULL CHECK (how IN ('in_person', 'phone', 'email', 'letter', 'other')),
  confirmed_on date NOT NULL CHECK (confirmed_on >= DATE '2000-01-01'),
  recorded_by uuid NOT NULL REFERENCES users(id),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  withdrawn_at timestamptz,
  CHECK (confirmed_on <= (recorded_at AT TIME ZONE 'Asia/Kolkata')::date)
);
CREATE INDEX lender_confirmations_group_idx ON lender_confirmations (group_id, confirmed_on DESC);

ALTER TABLE lender_confirmations ENABLE ROW LEVEL SECURITY;
CREATE POLICY lender_confirmations_select ON lender_confirmations FOR SELECT TO cobuy_app
  USING (is_active_member(group_id));
CREATE POLICY lender_confirmations_insert ON lender_confirmations FOR INSERT TO cobuy_app
  WITH CHECK (is_active_member(group_id) AND recorded_by = app_current_user_id() AND withdrawn_at IS NULL);
-- Only the person who recorded a confirmation can withdraw it.
CREATE POLICY lender_confirmations_withdraw ON lender_confirmations FOR UPDATE TO cobuy_app
  USING (is_active_member(group_id) AND recorded_by = app_current_user_id())
  WITH CHECK (is_active_member(group_id) AND recorded_by = app_current_user_id());
GRANT SELECT, INSERT (group_id, lender_name, product, what_confirmed, how, confirmed_on, recorded_by)
  ON lender_confirmations TO cobuy_app;
GRANT UPDATE (withdrawn_at) ON lender_confirmations TO cobuy_app;

-- ---------------------------------------------------------------------------
-- Partners (staff-curated directory)
-- ---------------------------------------------------------------------------
CREATE TABLE partners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL CHECK (category IN ('bank', 'hfc', 'lawyer', 'agent')),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  service_area text NOT NULL CHECK (length(trim(service_area)) BETWEEN 1 AND 200),
  state_code text NOT NULL CHECK (state_code ~ '^[A-Z]{2}$'),
  market_id text REFERENCES markets(id),
  verification_status text NOT NULL CHECK (verification_status IN ('unverified', 'verified', 'lapsed')),
  verification_note text CHECK (length(verification_note) <= 300),
  last_checked_on date NOT NULL,
  registration_ids text CHECK (length(registration_ids) <= 200),
  compensation_disclosure text NOT NULL CHECK (length(trim(compensation_disclosure)) BETWEEN 1 AND 300),
  contact_email text CHECK (contact_email ~ '^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$' AND length(contact_email) <= 254),
  contact_phone text CHECK (contact_phone ~ '^\+?[0-9 ()-]{6,20}$'),
  website text CHECK (website ~ '^https://[^\s<>"]+$' AND length(website) <= 300),
  is_demo boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'hidden' CHECK (status IN ('listed', 'hidden')),
  updated_by uuid REFERENCES users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (contact_email IS NOT NULL OR contact_phone IS NOT NULL OR website IS NOT NULL)
);

ALTER TABLE partners ENABLE ROW LEVEL SECURITY;
CREATE POLICY partners_select ON partners FOR SELECT TO cobuy_app
  USING ((status = 'listed' AND app_current_user_id() IS NOT NULL) OR is_platform_admin());
CREATE POLICY partners_insert ON partners FOR INSERT TO cobuy_app
  WITH CHECK (is_platform_admin() AND updated_by = app_current_user_id());
CREATE POLICY partners_update ON partners FOR UPDATE TO cobuy_app
  USING (is_platform_admin()) WITH CHECK (is_platform_admin() AND updated_by = app_current_user_id());
GRANT SELECT, INSERT, UPDATE ON partners TO cobuy_app;

-- ---------------------------------------------------------------------------
-- Handoffs: a member's consent to pass their own summary to one partner
-- ---------------------------------------------------------------------------
CREATE TABLE handoffs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  partner_id uuid NOT NULL REFERENCES partners(id),
  member_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  fields_shared text[] NOT NULL DEFAULT '{}',
  scenario_id uuid,
  consent_purpose text NOT NULL CHECK (consent_purpose = 'partner_handoff'),
  consent_version text NOT NULL CHECK (length(consent_version) <= 40),
  consented_at timestamptz NOT NULL DEFAULT now(),
  withdrawn_at timestamptz,
  FOREIGN KEY (scenario_id, group_id) REFERENCES scenarios (id, group_id),
  CHECK (fields_shared <@ ARRAY['intended_use', 'target_locality', 'timeline', 'contribution_range',
    'monthly_range', 'occupancy_plan', 'constraints_note', 'share_approach_note']::text[]),
  CHECK (cardinality(fields_shared) <= 8)
);
CREATE INDEX handoffs_member_idx ON handoffs (member_id, group_id, consented_at DESC);

ALTER TABLE handoffs ENABLE ROW LEVEL SECURITY;
CREATE POLICY handoffs_select ON handoffs FOR SELECT TO cobuy_app
  USING (member_id = app_current_user_id() AND is_active_member(group_id));
CREATE POLICY handoffs_insert ON handoffs FOR INSERT TO cobuy_app
  WITH CHECK (member_id = app_current_user_id() AND is_active_member(group_id) AND withdrawn_at IS NULL
              AND EXISTS (SELECT 1 FROM partners p WHERE p.id = partner_id AND p.status = 'listed'));
CREATE POLICY handoffs_withdraw ON handoffs FOR UPDATE TO cobuy_app
  USING (member_id = app_current_user_id() AND is_active_member(group_id))
  WITH CHECK (member_id = app_current_user_id());
GRANT SELECT, INSERT (group_id, partner_id, member_id, fields_shared, scenario_id, consent_purpose, consent_version)
  ON handoffs TO cobuy_app;
GRANT UPDATE (withdrawn_at) ON handoffs TO cobuy_app;

REVOKE ALL ON FUNCTION is_platform_admin(), scenario_limit(), scenarios_enforce_limit() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION is_platform_admin(), scenario_limit() TO cobuy_app;
