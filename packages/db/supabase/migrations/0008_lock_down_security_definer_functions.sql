-- 0008_lock_down_security_definer_functions.sql
-- TACC Worship & Services (PAW):
--   1. Set immutable search_path on public.set_updated_at() (clears Advisor 0011).
--   2. Add auth.users signup trigger public.handle_new_auth_user() to auto-create
--      public.profiles rows with least-privilege role='member', status='pending_approval'.
--   3. Revoke default PUBLIC/anon EXECUTE on all 14 SECURITY DEFINER functions
--      (clears Advisor 0028), revoke authenticated EXECUTE on all 7 trigger functions,
--      and explicitly grant authenticated EXECUTE only on the 5 RLS helpers and 2 RPCs.

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_raw_name text;
  v_full_name text;
BEGIN
  IF NEW.email IS NULL THEN
    RETURN NEW;
  END IF;

  v_raw_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'name'), ''),
    split_part(NEW.email, '@', 1)
  );

  IF char_length(trim(COALESCE(v_raw_name, ''))) < 2 THEN
    v_full_name := 'TACC Member';
  ELSE
    v_full_name := trim(v_raw_name);
  END IF;

  -- Never read role or status from user-editable raw_user_meta_data.
  INSERT INTO public.profiles (id, email, full_name, role, status)
  VALUES (NEW.id, lower(NEW.email), v_full_name, 'member', 'pending_approval')
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Revoke default PUBLIC and anon EXECUTE on all 14 SECURITY DEFINER functions.
REVOKE ALL ON FUNCTION public.apply_template_to_service(uuid, uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.current_user_role() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.duplicate_service_template(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.guard_assignments_update() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.guard_notifications_update() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.guard_profiles_update() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.guard_ros_cue_columns() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.guard_swaps_update() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.guard_template_items_cue_columns() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_active_member() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_any_team_lead() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_lead_of_team_slug(public.team_slug) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_team_lead_of(uuid) FROM PUBLIC, anon;

-- Trigger functions execute internally; authenticated users must not call them via RPC.
REVOKE ALL ON FUNCTION public.guard_assignments_update() FROM authenticated;
REVOKE ALL ON FUNCTION public.guard_notifications_update() FROM authenticated;
REVOKE ALL ON FUNCTION public.guard_profiles_update() FROM authenticated;
REVOKE ALL ON FUNCTION public.guard_ros_cue_columns() FROM authenticated;
REVOKE ALL ON FUNCTION public.guard_swaps_update() FROM authenticated;
REVOKE ALL ON FUNCTION public.guard_template_items_cue_columns() FROM authenticated;
REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM authenticated;

-- Explicitly grant authenticated EXECUTE on RLS helpers and template RPCs only.
GRANT EXECUTE ON FUNCTION public.is_active_member() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_team_lead_of(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_lead_of_team_slug(public.team_slug) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_any_team_lead() TO authenticated;
GRANT EXECUTE ON FUNCTION public.apply_template_to_service(uuid, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.duplicate_service_template(uuid, text) TO authenticated;
