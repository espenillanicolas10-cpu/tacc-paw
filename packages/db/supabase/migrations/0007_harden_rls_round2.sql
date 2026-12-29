-- 0007_harden_rls_round2.sql
-- TACC Worship & Services (PAW): Batch 1 security hardening (round 2).
-- Closes remaining RLS gaps from the senior security audit:
--   - C2: swap_requests INSERT IDOR (ownership check) & state-machine forgery
--   - H3: service_assignments UPDATE cross-team position escalation + explicit WITH CHECK
--   - H4: suspended/pending user bypass on swap_requests RLS & guard trigger
--   - H10: unassigned team_lead RLS bypass (is_any_team_lead()), cue guards on
--          service_template_items, and SECURITY DEFINER RPCs for apply/duplicate template
--   - M7: notifications UPDATE column guard + storage.objects policies for avatars/chord-pdfs

-- 1. Helper: true only when active team_lead actually leads at least one team
CREATE OR REPLACE FUNCTION public.is_any_team_lead()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.team_leads tl ON tl.profile_id = p.id
    WHERE p.id = auth.uid()
      AND p.status = 'active'
      AND p.role = 'team_lead'
  );
$$;

-- 2. Replace role-only team_lead checks with is_any_team_lead() (H10)
DROP POLICY IF EXISTS services_select_active ON services;
CREATE POLICY services_select_active ON services
  FOR SELECT USING (
    public.current_user_role() = 'ministry_admin'
    OR public.is_any_team_lead()
    OR (
      public.is_active_member()
      AND status IN ('published', 'completed')
    )
  );

DROP POLICY IF EXISTS services_insert_lead_or_admin ON services;
CREATE POLICY services_insert_lead_or_admin ON services
  FOR INSERT WITH CHECK (
    public.current_user_role() = 'ministry_admin'
    OR public.is_any_team_lead()
  );

DROP POLICY IF EXISTS services_update_lead_or_admin ON services;
CREATE POLICY services_update_lead_or_admin ON services
  FOR UPDATE USING (
    public.current_user_role() = 'ministry_admin'
    OR public.is_any_team_lead()
  )
  WITH CHECK (
    public.current_user_role() = 'ministry_admin'
    OR public.is_any_team_lead()
  );

DROP POLICY IF EXISTS assignments_select_active ON service_assignments;
CREATE POLICY assignments_select_active ON service_assignments
  FOR SELECT USING (
    public.current_user_role() = 'ministry_admin'
    OR public.is_any_team_lead()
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
    public.current_user_role() = 'ministry_admin'
    OR public.is_any_team_lead()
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

DROP POLICY IF EXISTS ros_write_lead_or_admin ON run_of_show_items;
CREATE POLICY ros_write_lead_or_admin ON run_of_show_items
  FOR ALL USING (
    public.current_user_role() = 'ministry_admin'
    OR public.is_any_team_lead()
  )
  WITH CHECK (
    public.current_user_role() = 'ministry_admin'
    OR public.is_any_team_lead()
  );

DROP POLICY IF EXISTS templates_insert_update_lead_or_admin ON service_templates;
CREATE POLICY templates_insert_update_lead_or_admin ON service_templates
  FOR INSERT WITH CHECK (
    public.current_user_role() = 'ministry_admin'
    OR public.is_any_team_lead()
  );

DROP POLICY IF EXISTS templates_update_lead_or_admin ON service_templates;
CREATE POLICY templates_update_lead_or_admin ON service_templates
  FOR UPDATE USING (
    public.current_user_role() = 'ministry_admin'
    OR public.is_any_team_lead()
  )
  WITH CHECK (
    public.current_user_role() = 'ministry_admin'
    OR public.is_any_team_lead()
  );

DROP POLICY IF EXISTS template_items_write_lead_or_admin ON service_template_items;
CREATE POLICY template_items_write_lead_or_admin ON service_template_items
  FOR ALL USING (
    public.current_user_role() = 'ministry_admin'
    OR public.is_any_team_lead()
  )
  WITH CHECK (
    public.current_user_role() = 'ministry_admin'
    OR public.is_any_team_lead()
  );

DROP POLICY IF EXISTS blockouts_select_own_or_lead ON blockout_dates;
CREATE POLICY blockouts_select_own_or_lead ON blockout_dates
  FOR SELECT USING (
    (profile_id = auth.uid() AND public.is_active_member())
    OR public.current_user_role() = 'ministry_admin'
    OR public.is_any_team_lead()
  );

-- 3. Close swap_requests INSERT IDOR / state forgery (C2) & suspended bypass (H4)
DROP POLICY IF EXISTS swaps_select_involved_or_scoped ON swap_requests;
CREATE POLICY swaps_select_involved_or_scoped ON swap_requests
  FOR SELECT USING (
    (
      public.is_active_member()
      AND (requester_id = auth.uid() OR target_profile_id = auth.uid())
    )
    OR public.current_user_role() = 'ministry_admin'
    OR EXISTS (
      SELECT 1
      FROM public.service_assignments sa
      JOIN public.positions pos ON pos.id = sa.position_id
      WHERE sa.id = swap_requests.assignment_id
        AND public.is_team_lead_of(pos.team_id)
    )
  );

DROP POLICY IF EXISTS swaps_insert_requester ON swap_requests;
CREATE POLICY swaps_insert_requester ON swap_requests
  FOR INSERT WITH CHECK (
    requester_id = auth.uid()
    AND public.is_active_member()
    AND status = 'pending_peer'
    AND peer_note IS NULL
    AND peer_responded_at IS NULL
    AND lead_reviewer_id IS NULL
    AND lead_note IS NULL
    AND lead_reviewed_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.service_assignments sa
      WHERE sa.id = swap_requests.assignment_id
        AND sa.profile_id = auth.uid()
        AND sa.status <> 'declined'
    )
  );

DROP POLICY IF EXISTS swaps_update_involved_or_scoped ON swap_requests;
CREATE POLICY swaps_update_involved_or_scoped ON swap_requests
  FOR UPDATE USING (
    (
      public.is_active_member()
      AND (requester_id = auth.uid() OR target_profile_id = auth.uid())
    )
    OR public.current_user_role() = 'ministry_admin'
    OR EXISTS (
      SELECT 1
      FROM public.service_assignments sa
      JOIN public.positions pos ON pos.id = sa.position_id
      WHERE sa.id = swap_requests.assignment_id
        AND public.is_team_lead_of(pos.team_id)
    )
  )
  WITH CHECK (
    (
      public.is_active_member()
      AND (requester_id = auth.uid() OR target_profile_id = auth.uid())
    )
    OR public.current_user_role() = 'ministry_admin'
    OR EXISTS (
      SELECT 1
      FROM public.service_assignments sa
      JOIN public.positions pos ON pos.id = sa.position_id
      WHERE sa.id = swap_requests.assignment_id
        AND public.is_team_lead_of(pos.team_id)
    )
  );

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

-- 4. Close cross-team position escalation on service_assignments UPDATE (H3)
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

DROP POLICY IF EXISTS assignments_update_own_or_scoped ON service_assignments;
CREATE POLICY assignments_update_own_or_scoped ON service_assignments
  FOR UPDATE USING (
    (profile_id = auth.uid() AND public.is_active_member())
    OR public.current_user_role() = 'ministry_admin'
    OR EXISTS (
      SELECT 1 FROM public.positions pos
      WHERE pos.id = service_assignments.position_id
        AND public.is_team_lead_of(pos.team_id)
    )
  )
  WITH CHECK (
    (profile_id = auth.uid() AND public.is_active_member())
    OR public.current_user_role() = 'ministry_admin'
    OR EXISTS (
      SELECT 1 FROM public.positions pos
      WHERE pos.id = service_assignments.position_id
        AND public.is_team_lead_of(pos.team_id)
    )
  );

-- 5. Cue-column guard on service_template_items (H10)
CREATE OR REPLACE FUNCTION public.guard_template_items_cue_columns()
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

DROP TRIGGER IF EXISTS trg_guard_template_items_cue_columns ON service_template_items;
CREATE TRIGGER trg_guard_template_items_cue_columns
  BEFORE INSERT OR UPDATE ON service_template_items
  FOR EACH ROW EXECUTE FUNCTION public.guard_template_items_cue_columns();

-- 6. SECURITY DEFINER RPCs for atomic multi-team template apply & duplicate (H10)
CREATE OR REPLACE FUNCTION public.apply_template_to_service(
  p_service_id uuid,
  p_template_id uuid,
  p_mode text DEFAULT 'append'
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_start_order integer := 0;
  v_inserted_count integer := 0;
BEGIN
  IF public.current_user_role() IS DISTINCT FROM 'ministry_admin'
    AND NOT public.is_any_team_lead()
  THEN
    RAISE EXCEPTION 'Only Team Leads and Ministry Admins may apply templates.'
      USING ERRCODE = '42501';
  END IF;

  IF p_mode NOT IN ('replace', 'append') THEN
    RAISE EXCEPTION 'Mode must be replace or append.'
      USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.services WHERE id = p_service_id) THEN
    RAISE EXCEPTION 'Service not found.'
      USING ERRCODE = 'P0002';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.service_templates WHERE id = p_template_id) THEN
    RAISE EXCEPTION 'Service template not found.'
      USING ERRCODE = 'P0002';
  END IF;

  IF p_mode = 'replace' THEN
    DELETE FROM public.run_of_show_items WHERE service_id = p_service_id;
    v_start_order := 0;
  ELSE
    SELECT COALESCE(MAX(sort_order), 0) INTO v_start_order
    FROM public.run_of_show_items
    WHERE service_id = p_service_id;
  END IF;

  INSERT INTO public.run_of_show_items (
    service_id,
    sort_order,
    item_type,
    title,
    duration_seconds,
    song_id,
    song_key_override,
    assignee_label,
    cue_music,
    cue_tech,
    cue_presentor,
    cue_usher
  )
  SELECT
    p_service_id,
    v_start_order + ROW_NUMBER() OVER (ORDER BY ti.sort_order ASC),
    ti.item_type,
    ti.title,
    ti.duration_seconds,
    NULL,
    NULL,
    ti.assignee_label,
    ti.cue_music,
    ti.cue_tech,
    ti.cue_presentor,
    ti.cue_usher
  FROM public.service_template_items ti
  WHERE ti.template_id = p_template_id;

  GET DIAGNOSTICS v_inserted_count = ROW_COUNT;

  UPDATE public.services
  SET template_id = p_template_id, updated_at = now()
  WHERE id = p_service_id;

  RETURN v_inserted_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.duplicate_service_template(
  p_template_id uuid,
  p_name text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_source public.service_templates%ROWTYPE;
  v_new_id uuid;
  v_target_name text;
  v_suffix text;
  v_counter integer := 1;
BEGIN
  IF public.current_user_role() IS DISTINCT FROM 'ministry_admin'
    AND NOT public.is_any_team_lead()
  THEN
    RAISE EXCEPTION 'Only Team Leads and Ministry Admins may duplicate templates.'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_source
  FROM public.service_templates
  WHERE id = p_template_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Service template not found.'
      USING ERRCODE = 'P0002';
  END IF;

  IF p_name IS NOT NULL AND char_length(trim(p_name)) >= 2 THEN
    v_target_name := left(trim(p_name), 100);
  ELSE
    LOOP
      v_suffix := CASE WHEN v_counter = 1 THEN ' (Copy)' ELSE ' (Copy ' || v_counter || ')' END;
      v_target_name := rtrim(left(v_source.name, 100 - char_length(v_suffix))) || v_suffix;
      EXIT WHEN NOT EXISTS (
        SELECT 1 FROM public.service_templates WHERE lower(name) = lower(v_target_name)
      );
      v_counter := v_counter + 1;
      EXIT WHEN v_counter >= 1000;
    END LOOP;
  END IF;

  INSERT INTO public.service_templates (name, description, default_start, created_by)
  VALUES (v_target_name, v_source.description, v_source.default_start, auth.uid())
  RETURNING id INTO v_new_id;

  INSERT INTO public.service_template_items (
    template_id,
    sort_order,
    item_type,
    title,
    duration_seconds,
    assignee_label,
    cue_music,
    cue_tech,
    cue_presentor,
    cue_usher
  )
  SELECT
    v_new_id,
    ti.sort_order,
    ti.item_type,
    ti.title,
    ti.duration_seconds,
    ti.assignee_label,
    ti.cue_music,
    ti.cue_tech,
    ti.cue_presentor,
    ti.cue_usher
  FROM public.service_template_items ti
  WHERE ti.template_id = p_template_id
  ORDER BY ti.sort_order ASC;

  RETURN v_new_id;
END;
$$;

-- 7. Restrict notifications UPDATE to read_at for non-admins (M7)
CREATE OR REPLACE FUNCTION public.guard_notifications_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND public.current_user_role() IS DISTINCT FROM 'ministry_admin' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
      OR NEW.profile_id IS DISTINCT FROM OLD.profile_id
      OR NEW.type IS DISTINCT FROM OLD.type
      OR NEW.title IS DISTINCT FROM OLD.title
      OR NEW.body IS DISTINCT FROM OLD.body
      OR NEW.link_url IS DISTINCT FROM OLD.link_url
      OR NEW.metadata IS DISTINCT FROM OLD.metadata
      OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
      RAISE EXCEPTION 'Members may only mark their notifications as read.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_notifications_update ON notifications;
CREATE TRIGGER trg_guard_notifications_update
  BEFORE UPDATE ON notifications
  FOR EACH ROW EXECUTE FUNCTION public.guard_notifications_update();

-- 8. Storage bucket RLS policies for avatars & chord-pdfs (M7)
DROP POLICY IF EXISTS avatars_insert_own ON storage.objects;
CREATE POLICY avatars_insert_own ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'avatars'
    AND public.is_active_member()
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS avatars_update_own ON storage.objects;
CREATE POLICY avatars_update_own ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'avatars'
    AND public.is_active_member()
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND public.is_active_member()
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS avatars_delete_own ON storage.objects;
CREATE POLICY avatars_delete_own ON storage.objects
  FOR DELETE USING (
    bucket_id = 'avatars'
    AND public.is_active_member()
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS chord_pdfs_select_active ON storage.objects;
CREATE POLICY chord_pdfs_select_active ON storage.objects
  FOR SELECT USING (
    bucket_id = 'chord-pdfs'
    AND public.is_active_member()
  );

DROP POLICY IF EXISTS chord_pdfs_write_music_lead_or_admin ON storage.objects;
CREATE POLICY chord_pdfs_write_music_lead_or_admin ON storage.objects
  FOR ALL USING (
    bucket_id = 'chord-pdfs'
    AND (
      public.current_user_role() = 'ministry_admin'
      OR public.is_lead_of_team_slug('music')
    )
  )
  WITH CHECK (
    bucket_id = 'chord-pdfs'
    AND (
      public.current_user_role() = 'ministry_admin'
      OR public.is_lead_of_team_slug('music')
    )
  );
