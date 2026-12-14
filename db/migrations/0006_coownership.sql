-- 0006_coownership.sql
-- Phase 4: co-ownership decision workspace and the legal template registry.
--
--   * coownership_topics: one row per group and topic, with status, an owner who moves it
--     forward, discussion notes and the group's agreed wording. Group data: every active
--     member reads and writes it as themselves.
--   * coownership_agreements: a member saying "I agree with this wording". Each row stores
--     a hash of the wording it refers to, so changing the wording leaves old agreements
--     visibly out of date instead of silently carrying them over.
--   * legal_templates: a registry of lawyer-reviewed documents with jurisdiction, version,
--     reviewer and review date. Staff write it; members can read only approved rows, and the
--     server also hides them while FLAG_LEGAL_TEMPLATES is off.

CREATE TABLE coownership_topics (
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  topic_key text NOT NULL CHECK (topic_key ~ '^[a-z_]{3,64}$'),
  status text NOT NULL DEFAULT 'not_started'
    CHECK (status IN ('not_started', 'discussing', 'agreed_in_principle', 'ask_lawyer', 'not_applicable')),
  owner_id uuid REFERENCES users(id),
  notes text CHECK (length(notes) <= 2000),
  agreed_text text CHECK (length(agreed_text) <= 2000),
  updated_by uuid NOT NULL REFERENCES users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, topic_key)
);

ALTER TABLE coownership_topics ENABLE ROW LEVEL SECURITY;
CREATE POLICY coownership_topics_select ON coownership_topics FOR SELECT TO cobuy_app
  USING (is_active_member(group_id));
-- The owner, when set, must be an active member of the same group.
CREATE POLICY coownership_topics_insert ON coownership_topics FOR INSERT TO cobuy_app
  WITH CHECK (is_active_member(group_id) AND updated_by = app_current_user_id()
              AND (owner_id IS NULL OR EXISTS (SELECT 1 FROM memberships m
                   WHERE m.group_id = coownership_topics.group_id AND m.user_id = owner_id AND m.status = 'active')));
CREATE POLICY coownership_topics_update ON coownership_topics FOR UPDATE TO cobuy_app
  USING (is_active_member(group_id))
  WITH CHECK (is_active_member(group_id) AND updated_by = app_current_user_id()
              AND (owner_id IS NULL OR EXISTS (SELECT 1 FROM memberships m
                   WHERE m.group_id = coownership_topics.group_id AND m.user_id = owner_id AND m.status = 'active')));
GRANT SELECT, INSERT, UPDATE ON coownership_topics TO cobuy_app;

CREATE TABLE coownership_agreements (
  group_id uuid NOT NULL,
  topic_key text NOT NULL,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text_sha256 text NOT NULL CHECK (text_sha256 ~ '^[0-9a-f]{64}$'),
  agreed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, topic_key, user_id),
  FOREIGN KEY (group_id, topic_key) REFERENCES coownership_topics (group_id, topic_key) ON DELETE CASCADE
);

ALTER TABLE coownership_agreements ENABLE ROW LEVEL SECURITY;
CREATE POLICY coownership_agreements_select ON coownership_agreements FOR SELECT TO cobuy_app
  USING (is_active_member(group_id));
-- Members record or withdraw only their own agreement, and only to the current wording.
CREATE POLICY coownership_agreements_insert ON coownership_agreements FOR INSERT TO cobuy_app
  WITH CHECK (user_id = app_current_user_id() AND is_active_member(group_id)
              AND EXISTS (SELECT 1 FROM coownership_topics t
                          WHERE t.group_id = coownership_agreements.group_id AND t.topic_key = coownership_agreements.topic_key
                            AND t.agreed_text IS NOT NULL
                            AND encode(sha256(convert_to(t.agreed_text, 'UTF8')), 'hex') = text_sha256));
CREATE POLICY coownership_agreements_update ON coownership_agreements FOR UPDATE TO cobuy_app
  USING (user_id = app_current_user_id() AND is_active_member(group_id))
  WITH CHECK (user_id = app_current_user_id() AND is_active_member(group_id)
              AND EXISTS (SELECT 1 FROM coownership_topics t
                          WHERE t.group_id = coownership_agreements.group_id AND t.topic_key = coownership_agreements.topic_key
                            AND t.agreed_text IS NOT NULL
                            AND encode(sha256(convert_to(t.agreed_text, 'UTF8')), 'hex') = text_sha256));
CREATE POLICY coownership_agreements_delete ON coownership_agreements FOR DELETE TO cobuy_app
  USING (user_id = app_current_user_id() AND is_active_member(group_id));
GRANT SELECT, INSERT, DELETE ON coownership_agreements TO cobuy_app;
GRANT UPDATE (text_sha256, agreed_at) ON coownership_agreements TO cobuy_app;

-- ---------------------------------------------------------------------------
-- Legal template registry
-- ---------------------------------------------------------------------------
CREATE TABLE legal_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 160),
  purpose text NOT NULL CHECK (length(trim(purpose)) BETWEEN 1 AND 500),
  state_code text NOT NULL CHECK (state_code ~ '^[A-Z]{2}$'),
  market_id text REFERENCES markets(id),
  version text NOT NULL CHECK (version ~ '^[A-Za-z0-9._-]{1,20}$'),
  document_url text CHECK (document_url ~ '^https://[^\s<>"]+$' AND length(document_url) <= 500),
  reviewer_name text CHECK (length(trim(reviewer_name)) BETWEEN 1 AND 120),
  reviewer_enrolment text CHECK (length(trim(reviewer_enrolment)) BETWEEN 1 AND 80),
  reviewed_on date,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'withdrawn')),
  notes text CHECK (length(notes) <= 1000),
  updated_by uuid REFERENCES users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (state_code, title, version),
  -- A template can be approved only with a named, enrolled reviewer, a review date and the document itself.
  CHECK (status <> 'approved' OR (reviewer_name IS NOT NULL AND reviewer_enrolment IS NOT NULL
                                  AND reviewed_on IS NOT NULL AND document_url IS NOT NULL))
);

ALTER TABLE legal_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY legal_templates_select ON legal_templates FOR SELECT TO cobuy_app
  USING ((status = 'approved' AND app_current_user_id() IS NOT NULL) OR is_platform_admin());
CREATE POLICY legal_templates_insert ON legal_templates FOR INSERT TO cobuy_app
  WITH CHECK (is_platform_admin() AND updated_by = app_current_user_id());
CREATE POLICY legal_templates_update ON legal_templates FOR UPDATE TO cobuy_app
  USING (is_platform_admin()) WITH CHECK (is_platform_admin() AND updated_by = app_current_user_id());
GRANT SELECT, INSERT, UPDATE ON legal_templates TO cobuy_app;
