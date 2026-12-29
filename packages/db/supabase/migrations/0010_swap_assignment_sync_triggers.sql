-- 0010_swap_assignment_sync_triggers.sql
-- TACC Worship & Services (PAW):
--   1. Persist swap_requests.previous_assignment_status so rejected/cancelled swaps
--      restore the exact pre-swap status (pending vs confirmed).
--   2. Add transaction-local guard bypass flag (app.bypass_assignment_guard) in
--      guard_assignments_update() so ONLY internal swap triggers can transition
--      swap_requested assignments atomically under RLS.
--   3. Add trg_sync_swap_insert (BEFORE INSERT) and trg_sync_swap_status_to_assignment
--      (AFTER UPDATE OF status) on public.swap_requests.
--   4. Revoke direct EXECUTE on all 4 trigger functions from PUBLIC, anon, authenticated.

ALTER TABLE public.swap_requests
  ADD COLUMN IF NOT EXISTS previous_assignment_status assignment_status NOT NULL DEFAULT 'pending';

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
    IF NOT public.is_active_member() THEN
      RAISE EXCEPTION 'Only active members may update swap requests.'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.id IS DISTINCT FROM OLD.id
      OR NEW.assignment_id IS DISTINCT FROM OLD.assignment_id
      OR NEW.requester_id IS DISTINCT FROM OLD.requester_id
      OR NEW.target_profile_id IS DISTINCT FROM OLD.target_profile_id
      OR NEW.previous_assignment_status IS DISTINCT FROM OLD.previous_assignment_status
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

CREATE OR REPLACE FUNCTION public.guard_assignments_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old_team_id uuid;
  v_new_team_id uuid;
BEGIN
  IF current_setting('app.bypass_assignment_guard', true) = 'on' THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS NOT NULL AND public.current_user_role() IS DISTINCT FROM 'ministry_admin' THEN
    SELECT pos.team_id INTO v_old_team_id
    FROM public.positions pos
    WHERE pos.id = OLD.position_id;

    SELECT pos.team_id INTO v_new_team_id
    FROM public.positions pos
    WHERE pos.id = NEW.position_id;

    IF NEW.position_id IS DISTINCT FROM OLD.position_id THEN
      IF v_old_team_id IS NULL
        OR v_new_team_id IS NULL
        OR NOT public.is_team_lead_of(v_old_team_id)
        OR NOT public.is_team_lead_of(v_new_team_id)
      THEN
        RAISE EXCEPTION 'Cannot move an assignment across teams without Admin or dual-team Lead scope.'
          USING ERRCODE = '42501';
      END IF;
    END IF;

    IF v_old_team_id IS NULL OR NOT public.is_team_lead_of(v_old_team_id) THEN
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

CREATE OR REPLACE FUNCTION public.sync_swap_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prev_status assignment_status;
BEGIN
  SELECT status INTO v_prev_status
  FROM public.service_assignments
  WHERE id = NEW.assignment_id
  FOR UPDATE;

  IF NOT FOUND OR v_prev_status = 'declined' THEN
    RAISE EXCEPTION 'Cannot request a swap for a missing or declined assignment.'
      USING ERRCODE = '42501';
  END IF;

  NEW.previous_assignment_status := v_prev_status;

  PERFORM set_config('app.bypass_assignment_guard', 'on', true);
  UPDATE public.service_assignments
  SET status = 'swap_requested',
      updated_at = now()
  WHERE id = NEW.assignment_id;
  PERFORM set_config('app.bypass_assignment_guard', 'off', true);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_swap_insert ON public.swap_requests;
CREATE TRIGGER trg_sync_swap_insert
  BEFORE INSERT ON public.swap_requests
  FOR EACH ROW EXECUTE FUNCTION public.sync_swap_insert();

CREATE OR REPLACE FUNCTION public.sync_swap_status_to_assignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.status IN ('pending_peer', 'pending_lead')
    AND NEW.status IN ('rejected', 'cancelled')
  THEN
    PERFORM set_config('app.bypass_assignment_guard', 'on', true);
    UPDATE public.service_assignments
    SET status = OLD.previous_assignment_status,
        updated_at = now()
    WHERE id = NEW.assignment_id;
    PERFORM set_config('app.bypass_assignment_guard', 'off', true);
  ELSIF OLD.status = 'pending_lead' AND NEW.status = 'approved' THEN
    PERFORM set_config('app.bypass_assignment_guard', 'on', true);
    UPDATE public.service_assignments
    SET profile_id = NEW.target_profile_id,
        status = 'confirmed',
        decline_reason = NULL,
        responded_at = now(),
        updated_at = now()
    WHERE id = NEW.assignment_id;
    PERFORM set_config('app.bypass_assignment_guard', 'off', true);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_swap_status_to_assignment ON public.swap_requests;
CREATE TRIGGER trg_sync_swap_status_to_assignment
  AFTER UPDATE OF status ON public.swap_requests
  FOR EACH ROW EXECUTE FUNCTION public.sync_swap_status_to_assignment();

REVOKE ALL ON FUNCTION public.guard_swaps_update() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_assignments_update() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_swap_insert() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_swap_status_to_assignment() FROM PUBLIC, anon, authenticated;
