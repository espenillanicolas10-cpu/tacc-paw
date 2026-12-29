-- 0009_add_profile_suspension_reason.sql
-- TACC Worship & Services (PAW):
--   1. Add profiles.suspension_reason (<= 240 chars) for parity with @paw/shared profileSchema.
--   2. Update public.guard_profiles_update() so non-admins cannot tamper with suspension_reason.
--   3. Re-apply least-privilege EXECUTE revocation on the trigger function.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS suspension_reason text
  CHECK (suspension_reason IS NULL OR char_length(suspension_reason) <= 240);

CREATE OR REPLACE FUNCTION public.guard_profiles_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND public.current_user_role() IS DISTINCT FROM 'ministry_admin' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
      OR NEW.email IS DISTINCT FROM OLD.email
      OR NEW.role IS DISTINCT FROM OLD.role
      OR NEW.status IS DISTINCT FROM OLD.status
      OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
      OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
      OR NEW.suspension_reason IS DISTINCT FROM OLD.suspension_reason
    THEN
      RAISE EXCEPTION 'Only Ministry Admins may modify identity, role, or approval fields.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_profiles_update() FROM PUBLIC, anon, authenticated;
