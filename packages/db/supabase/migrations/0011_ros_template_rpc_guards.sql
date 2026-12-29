-- 0011_ros_template_rpc_guards.sql
-- TACC Worship & Services (PAW):
--   1. Add transaction-local cue guard bypass flag (app.bypass_cue_guard) inside
--      guard_ros_cue_columns() and guard_template_items_cue_columns() so ONLY
--      SECURITY DEFINER template RPCs can copy cross-team cues cleanly under RLS.
--   2. Update apply_template_to_service() and duplicate_service_template() to wrap
--      their cross-team INSERT statements with app.bypass_cue_guard = 'on' / 'off'.
--   3. Add atomic reorder_run_of_show_items(p_service_id uuid, p_ordered_ids uuid[])
--      RPC leveraging the DEFERRABLE INITIALLY DEFERRED unique constraint.
--   4. Apply least-privilege EXECUTE revocations/grants.

CREATE OR REPLACE FUNCTION public.guard_ros_cue_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('app.bypass_cue_guard', true) = 'on' THEN
    RETURN NEW;
  END IF;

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

CREATE OR REPLACE FUNCTION public.guard_template_items_cue_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('app.bypass_cue_guard', true) = 'on' THEN
    RETURN NEW;
  END IF;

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

  PERFORM set_config('app.bypass_cue_guard', 'on', true);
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
  PERFORM set_config('app.bypass_cue_guard', 'off', true);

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

  PERFORM set_config('app.bypass_cue_guard', 'on', true);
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
  PERFORM set_config('app.bypass_cue_guard', 'off', true);

  RETURN v_new_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.reorder_run_of_show_items(
  p_service_id uuid,
  p_ordered_ids uuid[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total_count integer;
  v_distinct_count integer;
  v_matching_count integer;
BEGIN
  IF public.current_user_role() IS DISTINCT FROM 'ministry_admin'
    AND NOT public.is_any_team_lead()
  THEN
    RAISE EXCEPTION 'Only Team Leads and Ministry Admins may reorder the timeline.'
      USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.services WHERE id = p_service_id) THEN
    RAISE EXCEPTION 'Service not found.'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT COUNT(*) INTO v_total_count
  FROM public.run_of_show_items
  WHERE service_id = p_service_id;

  SELECT COUNT(DISTINCT id) INTO v_distinct_count
  FROM unnest(COALESCE(p_ordered_ids, ARRAY[]::uuid[])) AS id;

  SELECT COUNT(*) INTO v_matching_count
  FROM public.run_of_show_items
  WHERE service_id = p_service_id
    AND id = ANY(COALESCE(p_ordered_ids, ARRAY[]::uuid[]));

  IF COALESCE(array_length(p_ordered_ids, 1), 0) <> v_total_count
    OR v_distinct_count <> v_total_count
    OR v_matching_count <> v_total_count
  THEN
    RAISE EXCEPTION 'orderedItemIds must contain every item ID of the service exactly once.'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.run_of_show_items r
  SET sort_order = ord.new_order::integer,
      updated_at = now()
  FROM unnest(p_ordered_ids) WITH ORDINALITY AS ord(item_id, new_order)
  WHERE r.id = ord.item_id
    AND r.service_id = p_service_id;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_ros_cue_columns() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_template_items_cue_columns() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.apply_template_to_service(uuid, uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.duplicate_service_template(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reorder_run_of_show_items(uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_template_to_service(uuid, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.duplicate_service_template(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reorder_run_of_show_items(uuid, uuid[]) TO authenticated;
