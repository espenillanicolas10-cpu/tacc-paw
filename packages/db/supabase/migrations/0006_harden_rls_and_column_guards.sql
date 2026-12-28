-- 0006_harden_rls_and_column_guards.sql
-- TACC Worship & Services (PAW): Batch 1 security hardening.
-- Enforces invite team scope, hides draft/cancelled services from members,
-- adds column/state-transition guard triggers across profiles/assignments/swaps/run_of_show_items,
-- and makes run_of_show_items (service_id, sort_order) deferrable for atomic reordering.

-- 1. Support team-scoped team_lead invites
ALTER TABLE invites
  ADD COLUMN IF NOT EXISTS led_team_ids uuid[] NOT NULL DEFAULT '{}';

-- 2. Hide draft & cancelled services (and child records) from regular members
DROP POLICY IF EXISTS services_select_active ON services;
CREATE POLICY services_select_active ON services
  FOR SELECT USING (
    public.current_user_role() IN ('ministry_admin', 'team_lead')
    OR (
      public.is_active_member()
      AND status IN ('published', 'completed')
    )
  );

DROP POLICY IF EXISTS assignments_select_active ON service_assignments;
CREATE POLICY assignments_select_active ON service_assignments
  FOR SELECT USING (
    public.current_user_role() IN ('ministry_admin', 'team_lead')
    OR (
      public.is_active_member()
      AND EXISTS (
        SELECT 1
        FROM public.services s
        WHERE s.id = service_assignments.service_id
          AND s.status IN ('published', 'completed')
      )
    )
  );

DROP POLICY IF EXISTS ros_select_active ON run_of_show_items;
CREATE POLICY ros_select_active ON run_of_show_items
  FOR SELECT USING (
    public.current_user_role() IN ('ministry_admin', 'team_lead')
    OR (
      public.is_active_member()
      AND EXISTS (
        SELECT 1
        FROM public.services s
        WHERE s.id = run_of_show_items.service_id
          AND s.status IN ('published', 'completed')
      )
    )
  );

-- 3. Prevent self-escalation / immutable field tampering on profiles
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
    THEN
      RAISE EXCEPTION 'Only Ministry Admins may modify identity, role, or approval fields.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profiles_update ON profiles;
CREATE TRIGGER trg_guard_profiles_update
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profiles_update();

-- 4. Restrict member updates on service_assignments to confirm/decline only
CREATE OR REPLACE FUNCTION public.guard_assignments_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_team_id uuid;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    SELECT pos.team_id INTO v_team_id
    FROM public.positions pos
    WHERE pos.id = OLD.position_id;

    IF public.current_user_role() IS DISTINCT FROM 'ministry_admin'
      AND (v_team_id IS NULL OR NOT public.is_team_lead_of(v_team_id))
    THEN
      IF NEW.id IS DISTINCT FROM OLD.id
        OR NEW.service_id IS DISTINCT FROM OLD.service_id
        OR NEW.position_id IS DISTINCT FROM OLD.position_id
        OR NEW.profile_id IS DISTINCT FROM OLD.profile_id
        OR NEW.notes IS DISTINCT FROM OLD.notes
        OR NEW.conflict_override IS DISTINCT FROM OLD.conflict_override
        OR NEW.assigned_by IS DISTINCT FROM OLD.assigned_by
      THEN
        RAISE EXCEPTION 'Members may only confirm or decline their own assignments.'
          USING ERRCODE = '42501';
      END IF;

      IF OLD.status = 'swap_requested' THEN
        RAISE EXCEPTION 'Cannot respond to an assignment while a swap request is open.'
          USING ERRCODE = '42501';
      END IF;

      IF NEW.status NOT IN ('confirmed', 'declined') THEN
        RAISE EXCEPTION 'Members may only set assignment status to confirmed or declined.'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_assignments_update ON service_assignments;
CREATE TRIGGER trg_guard_assignments_update
  BEFORE UPDATE ON service_assignments
  FOR EACH ROW EXECUTE FUNCTION public.guard_assignments_update();

-- 5. Enforce 2-step state machine & role boundaries on swap_requests
CREATE OR REPLACE FUNCTION public.guard_swaps_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_team_id uuid;
  v_is_team_lead boolean := false;
BEGIN
  IF auth.uid() IS NOT NULL AND public.current_user_role() IS DISTINCT FROM 'ministry_admin' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
      OR NEW.assignment_id IS DISTINCT FROM OLD.assignment_id
      OR NEW.requester_id IS DISTINCT FROM OLD.requester_id
      OR NEW.target_profile_id IS DISTINCT FROM OLD.target_profile_id
    THEN
      RAISE EXCEPTION 'Swap identity fields cannot be modified.'
        USING ERRCODE = '42501';
    END IF;

    SELECT pos.team_id INTO v_team_id
    FROM public.service_assignments sa
    JOIN public.positions pos ON pos.id = sa.position_id
    WHERE sa.id = OLD.assignment_id;

    v_is_team_lead := v_team_id IS NOT NULL AND public.is_team_lead_of(v_team_id);

    IF v_is_team_lead AND OLD.status = 'pending_lead' AND NEW.status IN ('approved', 'rejected') THEN
      RETURN NEW;
    END IF;

    IF OLD.target_profile_id = auth.uid() THEN
      IF OLD.status = 'pending_peer'
        AND NEW.status IN ('pending_lead', 'rejected')
        AND NEW.lead_reviewer_id IS NOT DISTINCT FROM OLD.lead_reviewer_id
        AND NEW.lead_note IS NOT DISTINCT FROM OLD.lead_note
        AND NEW.lead_reviewed_at IS NOT DISTINCT FROM OLD.lead_reviewed_at
      THEN
        RETURN NEW;
      END IF;
    END IF;

    IF OLD.requester_id = auth.uid() THEN
      IF OLD.status IN ('pending_peer', 'pending_lead')
        AND NEW.status = 'cancelled'
        AND NEW.peer_note IS NOT DISTINCT FROM OLD.peer_note
        AND NEW.peer_responded_at IS NOT DISTINCT FROM OLD.peer_responded_at
        AND NEW.lead_reviewer_id IS NOT DISTINCT FROM OLD.lead_reviewer_id
        AND NEW.lead_note IS NOT DISTINCT FROM OLD.lead_note
        AND NEW.lead_reviewed_at IS NOT DISTINCT FROM OLD.lead_reviewed_at
      THEN
        RETURN NEW;
      END IF;
    END IF;

    RAISE EXCEPTION 'Invalid swap state transition or insufficient role scope.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_swaps_update ON swap_requests;
CREATE TRIGGER trg_guard_swaps_update
  BEFORE UPDATE ON swap_requests
  FOR EACH ROW EXECUTE FUNCTION public.guard_swaps_update();

-- 6. Enforce team-scoped cue columns on run_of_show_items
CREATE OR REPLACE FUNCTION public.guard_ros_cue_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND public.current_user_role() IS DISTINCT FROM 'ministry_admin' THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.cue_music IS NOT NULL AND NOT public.is_lead_of_team_slug('music') THEN
        RAISE EXCEPTION 'Only Music Team Leads or Ministry Admins may set cue_music.'
          USING ERRCODE = '42501';
      END IF;
      IF (NEW.cue_tech IS NOT NULL OR NEW.cue_presentor IS NOT NULL)
        AND NOT public.is_lead_of_team_slug('production')
      THEN
        RAISE EXCEPTION 'Only Production Team Leads or Ministry Admins may set cue_tech or cue_presentor.'
          USING ERRCODE = '42501';
      END IF;
      IF NEW.cue_usher IS NOT NULL AND NOT public.is_lead_of_team_slug('ushering') THEN
        RAISE EXCEPTION 'Only Ushering Team Leads or Ministry Admins may set cue_usher.'
          USING ERRCODE = '42501';
      END IF;
    ELSE
      IF NEW.cue_music IS DISTINCT FROM OLD.cue_music
        AND NOT public.is_lead_of_team_slug('music')
      THEN
        RAISE EXCEPTION 'Only Music Team Leads or Ministry Admins may edit cue_music.'
          USING ERRCODE = '42501';
      END IF;
      IF (NEW.cue_tech IS DISTINCT FROM OLD.cue_tech OR NEW.cue_presentor IS DISTINCT FROM OLD.cue_presentor)
        AND NOT public.is_lead_of_team_slug('production')
      THEN
        RAISE EXCEPTION 'Only Production Team Leads or Ministry Admins may edit cue_tech or cue_presentor.'
          USING ERRCODE = '42501';
      END IF;
      IF NEW.cue_usher IS DISTINCT FROM OLD.cue_usher
        AND NOT public.is_lead_of_team_slug('ushering')
      THEN
        RAISE EXCEPTION 'Only Ushering Team Leads or Ministry Admins may edit cue_usher.'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_ros_cue_columns ON run_of_show_items;
CREATE TRIGGER trg_guard_ros_cue_columns
  BEFORE INSERT OR UPDATE ON run_of_show_items
  FOR EACH ROW EXECUTE FUNCTION public.guard_ros_cue_columns();

-- 7. Make (service_id, sort_order) deferrable so atomic reorders never collide mid-statement
ALTER TABLE run_of_show_items
  DROP CONSTRAINT IF EXISTS run_of_show_items_service_id_sort_order_key;

ALTER TABLE run_of_show_items
  ADD CONSTRAINT run_of_show_items_service_id_sort_order_key
  UNIQUE (service_id, sort_order)
  DEFERRABLE INITIALLY DEFERRED;
