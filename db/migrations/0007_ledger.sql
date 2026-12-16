-- 0007_ledger.sql
-- Phase 5: after-purchase tracking.
--
--   * ledger_entries / ledger_splits: an append-only record of shared spending and of
--     repayments between members. Nothing is ever updated or deleted by the app: a correction
--     is a new row that points at the row it replaces (corrects_entry_id), and cancelling an
--     entry is a correction with is_void = true. The app role has SELECT only; every write goes
--     through app_record_ledger_entry(), which checks membership, splits and idempotency in
--     one transaction and writes the audit event.
--   * deed_records / deed_shares / deed_confirmations: ownership shares as written in the
--     registered sale deed. A member proposes them, the others confirm. Ledger code never
--     reads or writes these tables, and nothing derives shares from spending
--     (Transfer of Property Act s.45: shares are what the deed says).
--
-- The app never holds or moves money. These are the group's own notes of payments made
-- outside the app.

-- ---------------------------------------------------------------------------
-- Ledger
-- ---------------------------------------------------------------------------
CREATE TABLE ledger_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('expense', 'repayment')),
  corrects_entry_id uuid UNIQUE REFERENCES ledger_entries(id),
  is_void boolean NOT NULL DEFAULT false,
  correction_reason text,
  occurred_on date NOT NULL CHECK (occurred_on >= DATE '2000-01-01'),
  category text CHECK (category IS NULL OR category ~ '^[a-z_]{2,40}$'),
  description text NOT NULL CHECK (length(btrim(description)) BETWEEN 1 AND 160),
  note text CHECK (note IS NULL OR length(note) <= 1000),
  -- Up to ₹1,000 crore, in paise.
  amount_paise bigint NOT NULL CHECK (amount_paise > 0 AND amount_paise <= 1000000000000),
  paid_by uuid NOT NULL REFERENCES users(id),
  paid_to uuid REFERENCES users(id),
  created_by uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 80),
  UNIQUE (created_by, idempotency_key),
  CHECK ((kind = 'expense' AND paid_to IS NULL AND category IS NOT NULL)
      OR (kind = 'repayment' AND paid_to IS NOT NULL AND paid_to <> paid_by AND category IS NULL)),
  CHECK ((corrects_entry_id IS NULL AND correction_reason IS NULL AND NOT is_void)
      OR (corrects_entry_id IS NOT NULL AND correction_reason IS NOT NULL
          AND length(btrim(correction_reason)) BETWEEN 1 AND 300))
);
CREATE INDEX ledger_entries_group_idx ON ledger_entries (group_id, occurred_on DESC, created_at DESC);

CREATE TABLE ledger_splits (
  entry_id uuid NOT NULL REFERENCES ledger_entries(id) ON DELETE CASCADE,
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id),
  share_paise bigint NOT NULL CHECK (share_paise >= 0),
  PRIMARY KEY (entry_id, user_id)
);
CREATE INDEX ledger_splits_group_idx ON ledger_splits (group_id);

-- History is never rewritten, by anyone: UPDATE is refused even for the table owner.
-- (DELETE is granted to nobody; the owner keeps it only for a future, reviewed retention job
-- and for group deletion cascades.)
CREATE FUNCTION refuse_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
END $$;
CREATE TRIGGER ledger_entries_no_update BEFORE UPDATE ON ledger_entries FOR EACH ROW EXECUTE FUNCTION refuse_update();
CREATE TRIGGER ledger_splits_no_update BEFORE UPDATE ON ledger_splits FOR EACH ROW EXECUTE FUNCTION refuse_update();

ALTER TABLE ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE ledger_splits ENABLE ROW LEVEL SECURITY;
CREATE POLICY ledger_entries_select ON ledger_entries FOR SELECT TO cobuy_app USING (is_active_member(group_id));
CREATE POLICY ledger_splits_select ON ledger_splits FOR SELECT TO cobuy_app USING (is_active_member(group_id));
GRANT SELECT ON ledger_entries, ledger_splits TO cobuy_app;

-- Has this person ever been in the group? Payers and split members may have left since.
CREATE FUNCTION was_group_member(p_group_id uuid, p_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM memberships WHERE group_id = p_group_id AND user_id = p_user_id)
$$;

CREATE FUNCTION app_record_ledger_entry(
  p_group_id uuid,
  p_kind text,
  p_corrects uuid,
  p_void boolean,
  p_reason text,
  p_occurred_on date,
  p_category text,
  p_description text,
  p_note text,
  p_amount_paise bigint,
  p_paid_by uuid,
  p_paid_to uuid,
  p_splits jsonb,
  p_idempotency_key text
) RETURNS TABLE (entry_id uuid, is_new boolean)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := app_current_user_id();
  v_existing jsonb;
  v_orig ledger_entries%ROWTYPE;
  v_id uuid;
  v_split jsonb;
  v_total numeric := 0;
  v_positive int := 0;
  v_seen uuid[] := '{}';
  v_split_user uuid;
  v_share bigint;
  v_action text;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'not signed in'; END IF;
  IF NOT is_active_member(p_group_id) THEN RAISE EXCEPTION 'not a member'; END IF;
  IF p_idempotency_key IS NULL OR p_idempotency_key !~ '^[A-Za-z0-9_-]{16,80}$' THEN
    RAISE EXCEPTION 'invalid idempotency key';
  END IF;

  INSERT INTO idempotency_keys (user_id, key, action) VALUES (v_user, p_idempotency_key, 'ledger.record')
  ON CONFLICT (user_id, key) DO NOTHING;
  IF NOT FOUND THEN
    SELECT result INTO v_existing FROM idempotency_keys
    WHERE user_id = v_user AND key = p_idempotency_key AND action = 'ledger.record';
    IF v_existing IS NULL THEN RAISE EXCEPTION 'idempotency key already used'; END IF;
    RETURN QUERY SELECT (v_existing ->> 'entry_id')::uuid, false;
    RETURN;
  END IF;

  IF p_corrects IS NOT NULL THEN
    SELECT * INTO v_orig FROM ledger_entries WHERE id = p_corrects AND group_id = p_group_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'ledger entry not found'; END IF;
    IF EXISTS (SELECT 1 FROM ledger_entries WHERE corrects_entry_id = p_corrects) THEN
      RAISE EXCEPTION 'ledger entry already corrected';
    END IF;
    IF v_orig.is_void THEN RAISE EXCEPTION 'ledger entry is cancelled'; END IF;
    IF p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 1 AND 300 THEN
      RAISE EXCEPTION 'a correction needs a reason';
    END IF;
  ELSIF coalesce(p_void, false) THEN
    RAISE EXCEPTION 'only an existing entry can be cancelled';
  END IF;

  IF coalesce(p_void, false) THEN
    -- Cancelling copies the original as it stands, so the history reads clearly.
    INSERT INTO ledger_entries (group_id, kind, corrects_entry_id, is_void, correction_reason, occurred_on, category,
                                description, note, amount_paise, paid_by, paid_to, created_by, idempotency_key)
    VALUES (p_group_id, v_orig.kind, p_corrects, true, btrim(p_reason), v_orig.occurred_on, v_orig.category,
            v_orig.description, v_orig.note, v_orig.amount_paise, v_orig.paid_by, v_orig.paid_to, v_user, p_idempotency_key)
    RETURNING id INTO v_id;
    INSERT INTO ledger_splits (entry_id, group_id, user_id, share_paise)
    SELECT v_id, p_group_id, s.user_id, s.share_paise FROM ledger_splits s WHERE s.entry_id = p_corrects;
    v_action := 'ledger.cancel';
  ELSE
    IF p_corrects IS NOT NULL AND p_kind IS DISTINCT FROM v_orig.kind THEN
      RAISE EXCEPTION 'a correction keeps the entry type';
    END IF;
    IF p_occurred_on > (now() AT TIME ZONE 'Asia/Kolkata')::date THEN RAISE EXCEPTION 'date is in the future'; END IF;
    IF NOT was_group_member(p_group_id, p_paid_by) THEN RAISE EXCEPTION 'payer is not in this group'; END IF;
    IF p_kind = 'repayment' AND NOT was_group_member(p_group_id, p_paid_to) THEN
      RAISE EXCEPTION 'recipient is not in this group';
    END IF;

    INSERT INTO ledger_entries (group_id, kind, corrects_entry_id, correction_reason, occurred_on, category,
                                description, note, amount_paise, paid_by, paid_to, created_by, idempotency_key)
    VALUES (p_group_id, p_kind, p_corrects, nullif(btrim(p_reason), ''), p_occurred_on,
            CASE WHEN p_kind = 'expense' THEN p_category END, btrim(p_description), nullif(btrim(p_note), ''),
            p_amount_paise, p_paid_by, CASE WHEN p_kind = 'repayment' THEN p_paid_to END, v_user, p_idempotency_key)
    RETURNING id INTO v_id;

    IF p_kind = 'expense' THEN
      IF p_splits IS NULL OR jsonb_typeof(p_splits) <> 'array' OR jsonb_array_length(p_splits) = 0 THEN
        RAISE EXCEPTION 'an expense needs a split';
      END IF;
      FOR v_split IN SELECT * FROM jsonb_array_elements(p_splits) LOOP
        v_split_user := (v_split ->> 'user_id')::uuid;
        v_share := (v_split ->> 'share_paise')::bigint;
        IF v_split_user = ANY (v_seen) THEN RAISE EXCEPTION 'a person appears twice in the split'; END IF;
        IF NOT was_group_member(p_group_id, v_split_user) THEN RAISE EXCEPTION 'split member is not in this group'; END IF;
        IF v_share IS NULL OR v_share < 0 THEN RAISE EXCEPTION 'invalid split amount'; END IF;
        v_seen := v_seen || v_split_user;
        v_total := v_total + v_share;
        IF v_share > 0 THEN v_positive := v_positive + 1; END IF;
        INSERT INTO ledger_splits (entry_id, group_id, user_id, share_paise) VALUES (v_id, p_group_id, v_split_user, v_share);
      END LOOP;
      IF v_total <> p_amount_paise THEN RAISE EXCEPTION 'split does not add up to the amount'; END IF;
      IF v_positive = 0 THEN RAISE EXCEPTION 'an expense needs a split'; END IF;
    ELSIF p_splits IS NOT NULL AND jsonb_typeof(p_splits) = 'array' AND jsonb_array_length(p_splits) > 0 THEN
      RAISE EXCEPTION 'a repayment has no split';
    END IF;
    v_action := CASE WHEN p_corrects IS NULL THEN 'ledger.record' ELSE 'ledger.correct' END;
  END IF;

  -- No amounts or notes in the audit trail; the entry id is enough to find the row.
  INSERT INTO audit_events (actor_id, group_id, action, target_type, target_id)
  VALUES (v_user, p_group_id, v_action, 'ledger_entry', v_id::text);
  UPDATE idempotency_keys SET result = jsonb_build_object('entry_id', v_id)
  WHERE user_id = v_user AND key = p_idempotency_key;
  UPDATE groups SET last_activity_at = now() WHERE id = p_group_id;
  RETURN QUERY SELECT v_id, true;
END $$;

REVOKE ALL ON FUNCTION app_record_ledger_entry(uuid, text, uuid, boolean, text, date, text, text, text, bigint, uuid, uuid, jsonb, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_record_ledger_entry(uuid, text, uuid, boolean, text, date, text, text, text, bigint, uuid, uuid, jsonb, text) TO cobuy_app;
REVOKE ALL ON FUNCTION was_group_member(uuid, uuid) FROM PUBLIC;

-- ---------------------------------------------------------------------------
-- Deed shares
-- ---------------------------------------------------------------------------
CREATE TABLE deed_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  replaces_id uuid UNIQUE REFERENCES deed_records(id),
  deed_reference text NOT NULL CHECK (length(btrim(deed_reference)) BETWEEN 1 AND 120),
  registered_on date NOT NULL CHECK (registered_on >= DATE '1950-01-01'),
  has_outside_owners boolean NOT NULL DEFAULT false,
  note text CHECK (note IS NULL OR length(note) <= 500),
  entered_by uuid NOT NULL REFERENCES users(id),
  entered_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX deed_records_group_idx ON deed_records (group_id, entered_at DESC);

CREATE TABLE deed_shares (
  record_id uuid NOT NULL REFERENCES deed_records(id) ON DELETE CASCADE,
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id),
  numerator bigint NOT NULL CHECK (numerator > 0),
  denominator bigint NOT NULL CHECK (denominator > 0 AND denominator <= 1000000),
  CHECK (numerator <= denominator),
  PRIMARY KEY (record_id, user_id)
);

CREATE TABLE deed_confirmations (
  record_id uuid NOT NULL REFERENCES deed_records(id) ON DELETE CASCADE,
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  confirmed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (record_id, user_id)
);

CREATE TRIGGER deed_records_no_update BEFORE UPDATE ON deed_records FOR EACH ROW EXECUTE FUNCTION refuse_update();
CREATE TRIGGER deed_shares_no_update BEFORE UPDATE ON deed_shares FOR EACH ROW EXECUTE FUNCTION refuse_update();

ALTER TABLE deed_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE deed_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE deed_confirmations ENABLE ROW LEVEL SECURITY;
CREATE POLICY deed_records_select ON deed_records FOR SELECT TO cobuy_app USING (is_active_member(group_id));
CREATE POLICY deed_shares_select ON deed_shares FOR SELECT TO cobuy_app USING (is_active_member(group_id));
CREATE POLICY deed_confirmations_select ON deed_confirmations FOR SELECT TO cobuy_app USING (is_active_member(group_id));
-- Members confirm only for themselves, and only the record that is current for the group.
CREATE POLICY deed_confirmations_insert ON deed_confirmations FOR INSERT TO cobuy_app
  WITH CHECK (user_id = app_current_user_id() AND is_active_member(group_id)
              AND EXISTS (SELECT 1 FROM deed_records r WHERE r.id = record_id AND r.group_id = deed_confirmations.group_id)
              AND NOT EXISTS (SELECT 1 FROM deed_records n WHERE n.replaces_id = record_id));
CREATE POLICY deed_confirmations_delete ON deed_confirmations FOR DELETE TO cobuy_app
  USING (user_id = app_current_user_id() AND is_active_member(group_id));
GRANT SELECT ON deed_records, deed_shares TO cobuy_app;
GRANT SELECT, INSERT, DELETE ON deed_confirmations TO cobuy_app;

CREATE FUNCTION app_record_deed(
  p_group_id uuid,
  p_replaces uuid,
  p_reference text,
  p_registered_on date,
  p_outside_owners boolean,
  p_note text,
  p_shares jsonb,
  p_idempotency_key text
) RETURNS TABLE (record_id uuid, is_new boolean)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := app_current_user_id();
  v_existing jsonb;
  v_current uuid;
  v_id uuid;
  v_share jsonb;
  v_share_user uuid;
  v_n bigint;
  v_d bigint;
  v_seen uuid[] := '{}';
  -- Exact running total as a fraction a/b.
  v_a numeric := 0;
  v_b numeric := 1;
  v_g numeric;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'not signed in'; END IF;
  IF NOT is_active_member(p_group_id) THEN RAISE EXCEPTION 'not a member'; END IF;
  IF p_idempotency_key IS NULL OR p_idempotency_key !~ '^[A-Za-z0-9_-]{16,80}$' THEN
    RAISE EXCEPTION 'invalid idempotency key';
  END IF;

  INSERT INTO idempotency_keys (user_id, key, action) VALUES (v_user, p_idempotency_key, 'deed.record')
  ON CONFLICT (user_id, key) DO NOTHING;
  IF NOT FOUND THEN
    SELECT result INTO v_existing FROM idempotency_keys
    WHERE user_id = v_user AND key = p_idempotency_key AND action = 'deed.record';
    IF v_existing IS NULL THEN RAISE EXCEPTION 'idempotency key already used'; END IF;
    RETURN QUERY SELECT (v_existing ->> 'record_id')::uuid, false;
    RETURN;
  END IF;

  -- One current record per group: a new one must replace whatever is current now.
  PERFORM 1 FROM groups WHERE id = p_group_id FOR UPDATE;
  SELECT r.id INTO v_current FROM deed_records r
  WHERE r.group_id = p_group_id AND NOT EXISTS (SELECT 1 FROM deed_records n WHERE n.replaces_id = r.id);
  IF v_current IS DISTINCT FROM p_replaces THEN
    RAISE EXCEPTION 'deed record changed since it was opened';
  END IF;
  IF p_registered_on > (now() AT TIME ZONE 'Asia/Kolkata')::date THEN RAISE EXCEPTION 'date is in the future'; END IF;

  INSERT INTO deed_records (group_id, replaces_id, deed_reference, registered_on, has_outside_owners, note, entered_by)
  VALUES (p_group_id, p_replaces, btrim(p_reference), p_registered_on, coalesce(p_outside_owners, false),
          nullif(btrim(p_note), ''), v_user)
  RETURNING id INTO v_id;

  IF p_shares IS NULL OR jsonb_typeof(p_shares) <> 'array' OR jsonb_array_length(p_shares) = 0 THEN
    RAISE EXCEPTION 'a deed record needs at least one share';
  END IF;
  FOR v_share IN SELECT * FROM jsonb_array_elements(p_shares) LOOP
    v_share_user := (v_share ->> 'user_id')::uuid;
    v_n := (v_share ->> 'numerator')::bigint;
    v_d := (v_share ->> 'denominator')::bigint;
    IF v_share_user = ANY (v_seen) THEN RAISE EXCEPTION 'a person appears twice'; END IF;
    IF NOT was_group_member(p_group_id, v_share_user) THEN RAISE EXCEPTION 'owner is not in this group'; END IF;
    v_seen := v_seen || v_share_user;
    INSERT INTO deed_shares (record_id, group_id, user_id, numerator, denominator)
    VALUES (v_id, p_group_id, v_share_user, v_n, v_d);
    v_a := v_a * v_d + v_n * v_b;
    v_b := v_b * v_d;
    v_g := gcd(v_a, v_b);
    v_a := v_a / v_g;
    v_b := v_b / v_g;
  END LOOP;
  IF coalesce(p_outside_owners, false) THEN
    IF v_a >= v_b THEN RAISE EXCEPTION 'shares leave nothing for the other owners'; END IF;
  ELSIF v_a <> v_b THEN
    RAISE EXCEPTION 'shares do not add up to the whole property';
  END IF;

  -- The person entering it has checked it against the deed.
  INSERT INTO deed_confirmations (record_id, group_id, user_id) VALUES (v_id, p_group_id, v_user);
  INSERT INTO audit_events (actor_id, group_id, action, target_type, target_id)
  VALUES (v_user, p_group_id, CASE WHEN p_replaces IS NULL THEN 'deed.record' ELSE 'deed.correct' END, 'deed_record', v_id::text);
  UPDATE idempotency_keys SET result = jsonb_build_object('record_id', v_id)
  WHERE user_id = v_user AND key = p_idempotency_key;
  UPDATE groups SET last_activity_at = now() WHERE id = p_group_id;
  RETURN QUERY SELECT v_id, true;
END $$;

REVOKE ALL ON FUNCTION app_record_deed(uuid, uuid, text, date, boolean, text, jsonb, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_record_deed(uuid, uuid, text, date, boolean, text, jsonb, text) TO cobuy_app;
