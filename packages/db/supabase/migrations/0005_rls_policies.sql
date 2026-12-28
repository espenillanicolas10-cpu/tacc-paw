-- 0005_rls_policies.sql
-- TACC Worship & Services (PAW): 3-layer RBAC defense-in-depth helpers & RLS policies.

CREATE OR REPLACE FUNCTION public.is_active_member()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS ministry_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles
  WHERE id = auth.uid() AND status = 'active';
$$;

CREATE OR REPLACE FUNCTION public.is_team_lead_of(target_team_id uuid)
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
      AND tl.team_id = target_team_id
  );
$$;

CREATE OR REPLACE FUNCTION public.is_lead_of_team_slug(target_slug team_slug)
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
    JOIN public.teams t ON t.id = tl.team_id
    WHERE p.id = auth.uid()
      AND p.status = 'active'
      AND p.role = 'team_lead'
      AND t.slug = target_slug
  );
$$;

-- Enable RLS on all 17 domain tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE member_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_template_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE blockout_dates ENABLE ROW LEVEL SECURITY;
ALTER TABLE swap_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE songs ENABLE ROW LEVEL SECURITY;
ALTER TABLE song_media_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE run_of_show_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;

-- profiles
CREATE POLICY profiles_select_own_or_active ON profiles
  FOR SELECT USING (id = auth.uid() OR public.is_active_member());

CREATE POLICY profiles_update_own_or_admin ON profiles
  FOR UPDATE USING (
    (id = auth.uid() AND public.is_active_member())
    OR public.current_user_role() = 'ministry_admin'
  );

-- invites (Admin only)
CREATE POLICY invites_admin_all ON invites
  FOR ALL USING (public.current_user_role() = 'ministry_admin')
  WITH CHECK (public.current_user_role() = 'ministry_admin');

-- teams & team_leads
CREATE POLICY teams_select_active ON teams
  FOR SELECT USING (public.is_active_member());

CREATE POLICY teams_admin_write ON teams
  FOR ALL USING (public.current_user_role() = 'ministry_admin')
  WITH CHECK (public.current_user_role() = 'ministry_admin');

CREATE POLICY team_leads_select_active ON team_leads
  FOR SELECT USING (public.is_active_member());

CREATE POLICY team_leads_admin_write ON team_leads
  FOR ALL USING (public.current_user_role() = 'ministry_admin')
  WITH CHECK (public.current_user_role() = 'ministry_admin');

-- positions
CREATE POLICY positions_select_active ON positions
  FOR SELECT USING (public.is_active_member());

CREATE POLICY positions_admin_write ON positions
  FOR ALL USING (public.current_user_role() = 'ministry_admin')
  WITH CHECK (public.current_user_role() = 'ministry_admin');

-- member_positions
CREATE POLICY member_positions_select_active ON member_positions
  FOR SELECT USING (public.is_active_member());

CREATE POLICY member_positions_write_scoped ON member_positions
  FOR ALL USING (
    public.current_user_role() = 'ministry_admin'
    OR EXISTS (
      SELECT 1 FROM public.positions pos
      WHERE pos.id = member_positions.position_id
        AND public.is_team_lead_of(pos.team_id)
    )
  )
  WITH CHECK (
    public.current_user_role() = 'ministry_admin'
    OR EXISTS (
      SELECT 1 FROM public.positions pos
      WHERE pos.id = member_positions.position_id
        AND public.is_team_lead_of(pos.team_id)
    )
  );

-- service_templates & items
CREATE POLICY templates_select_active ON service_templates
  FOR SELECT USING (public.is_active_member());

CREATE POLICY templates_insert_update_lead_or_admin ON service_templates
  FOR INSERT WITH CHECK (public.current_user_role() IN ('ministry_admin', 'team_lead'));

CREATE POLICY templates_update_lead_or_admin ON service_templates
  FOR UPDATE USING (public.current_user_role() IN ('ministry_admin', 'team_lead'));

CREATE POLICY templates_delete_admin ON service_templates
  FOR DELETE USING (public.current_user_role() = 'ministry_admin');

CREATE POLICY template_items_select_active ON service_template_items
  FOR SELECT USING (public.is_active_member());

CREATE POLICY template_items_write_lead_or_admin ON service_template_items
  FOR ALL USING (public.current_user_role() IN ('ministry_admin', 'team_lead'))
  WITH CHECK (public.current_user_role() IN ('ministry_admin', 'team_lead'));

-- services
CREATE POLICY services_select_active ON services
  FOR SELECT USING (public.is_active_member());

CREATE POLICY services_insert_lead_or_admin ON services
  FOR INSERT WITH CHECK (public.current_user_role() IN ('ministry_admin', 'team_lead'));

CREATE POLICY services_update_lead_or_admin ON services
  FOR UPDATE USING (public.current_user_role() IN ('ministry_admin', 'team_lead'));

CREATE POLICY services_delete_admin ON services
  FOR DELETE USING (public.current_user_role() = 'ministry_admin');

-- service_assignments
CREATE POLICY assignments_select_active ON service_assignments
  FOR SELECT USING (public.is_active_member());

CREATE POLICY assignments_insert_scoped ON service_assignments
  FOR INSERT WITH CHECK (
    public.current_user_role() = 'ministry_admin'
    OR EXISTS (
      SELECT 1 FROM public.positions pos
      WHERE pos.id = service_assignments.position_id
        AND public.is_team_lead_of(pos.team_id)
    )
  );

CREATE POLICY assignments_update_own_or_scoped ON service_assignments
  FOR UPDATE USING (
    (profile_id = auth.uid() AND public.is_active_member())
    OR public.current_user_role() = 'ministry_admin'
    OR EXISTS (
      SELECT 1 FROM public.positions pos
      WHERE pos.id = service_assignments.position_id
        AND public.is_team_lead_of(pos.team_id)
    )
  );

CREATE POLICY assignments_delete_scoped ON service_assignments
  FOR DELETE USING (
    public.current_user_role() = 'ministry_admin'
    OR EXISTS (
      SELECT 1 FROM public.positions pos
      WHERE pos.id = service_assignments.position_id
        AND public.is_team_lead_of(pos.team_id)
    )
  );

-- blockout_dates
CREATE POLICY blockouts_select_own_or_lead ON blockout_dates
  FOR SELECT USING (
    (profile_id = auth.uid() AND public.is_active_member())
    OR public.current_user_role() IN ('ministry_admin', 'team_lead')
  );

CREATE POLICY blockouts_insert_own ON blockout_dates
  FOR INSERT WITH CHECK (profile_id = auth.uid() AND public.is_active_member());

CREATE POLICY blockouts_delete_own_or_admin ON blockout_dates
  FOR DELETE USING (
    (profile_id = auth.uid() AND public.is_active_member())
    OR public.current_user_role() = 'ministry_admin'
  );

-- swap_requests
CREATE POLICY swaps_select_involved_or_scoped ON swap_requests
  FOR SELECT USING (
    requester_id = auth.uid()
    OR target_profile_id = auth.uid()
    OR public.current_user_role() = 'ministry_admin'
    OR EXISTS (
      SELECT 1
      FROM public.service_assignments sa
      JOIN public.positions pos ON pos.id = sa.position_id
      WHERE sa.id = swap_requests.assignment_id
        AND public.is_team_lead_of(pos.team_id)
    )
  );

CREATE POLICY swaps_insert_requester ON swap_requests
  FOR INSERT WITH CHECK (requester_id = auth.uid() AND public.is_active_member());

CREATE POLICY swaps_update_involved_or_scoped ON swap_requests
  FOR UPDATE USING (
    requester_id = auth.uid()
    OR target_profile_id = auth.uid()
    OR public.current_user_role() = 'ministry_admin'
    OR EXISTS (
      SELECT 1
      FROM public.service_assignments sa
      JOIN public.positions pos ON pos.id = sa.position_id
      WHERE sa.id = swap_requests.assignment_id
        AND public.is_team_lead_of(pos.team_id)
    )
  );

-- songs & media (Music Lead or Admin write; all active members read)
CREATE POLICY songs_select_active ON songs
  FOR SELECT USING (public.is_active_member());

CREATE POLICY songs_write_music_lead_or_admin ON songs
  FOR ALL USING (
    public.current_user_role() = 'ministry_admin'
    OR public.is_lead_of_team_slug('music')
  )
  WITH CHECK (
    public.current_user_role() = 'ministry_admin'
    OR public.is_lead_of_team_slug('music')
  );

CREATE POLICY song_media_select_active ON song_media_links
  FOR SELECT USING (public.is_active_member());

CREATE POLICY song_media_write_music_lead_or_admin ON song_media_links
  FOR ALL USING (
    public.current_user_role() = 'ministry_admin'
    OR public.is_lead_of_team_slug('music')
  )
  WITH CHECK (
    public.current_user_role() = 'ministry_admin'
    OR public.is_lead_of_team_slug('music')
  );

-- run_of_show_items (all active read; leads/admin write — column-level cue checks enforced at API layer)
CREATE POLICY ros_select_active ON run_of_show_items
  FOR SELECT USING (public.is_active_member());

CREATE POLICY ros_write_lead_or_admin ON run_of_show_items
  FOR ALL USING (public.current_user_role() IN ('ministry_admin', 'team_lead'))
  WITH CHECK (public.current_user_role() IN ('ministry_admin', 'team_lead'));

-- notifications (own only)
CREATE POLICY notifications_select_own ON notifications
  FOR SELECT USING (profile_id = auth.uid() AND public.is_active_member());

CREATE POLICY notifications_update_own ON notifications
  FOR UPDATE USING (profile_id = auth.uid() AND public.is_active_member());

-- push_subscriptions (own only)
CREATE POLICY push_subs_all_own ON push_subscriptions
  FOR ALL USING (profile_id = auth.uid() AND public.is_active_member())
  WITH CHECK (profile_id = auth.uid() AND public.is_active_member());
