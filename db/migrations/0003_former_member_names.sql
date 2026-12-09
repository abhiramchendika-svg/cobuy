-- 0003_former_member_names.sql
-- Active members can see the display names of people who have left or been removed
-- from their group, so history ("Asha created the group") stays readable.
-- Former members still cannot see anyone in a group they are no longer in.
CREATE OR REPLACE FUNCTION shares_active_group_with(p_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM memberships mine
    JOIN memberships theirs ON theirs.group_id = mine.group_id
    WHERE mine.user_id = app_current_user_id() AND mine.status = 'active'
      AND theirs.user_id = p_user_id
  )
$$;
