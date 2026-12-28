-- 0004_notifications_and_indexes.sql
-- TACC Worship & Services (PAW): notifications, push subscriptions, 17 performance indexes & storage buckets.

CREATE TABLE notifications (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type            notification_type NOT NULL,
  title           text NOT NULL,
  body            text NOT NULL,
  link_url        text,
  metadata        jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at         timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE push_subscriptions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  endpoint        text NOT NULL UNIQUE,
  p256dh          text NOT NULL,
  auth            text NOT NULL,
  user_agent      text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  last_used_at    timestamptz
);

-- Identity & Onboarding
CREATE INDEX idx_profiles_status_role
  ON profiles (status, role);

CREATE INDEX idx_invites_token_unused
  ON invites (token)
  WHERE used_at IS NULL;

-- Teams & Positions
CREATE INDEX idx_positions_team_active
  ON positions (team_id, sort_order)
  WHERE is_active = true;

CREATE INDEX idx_member_positions_position
  ON member_positions (position_id, profile_id);

-- Services & Rostering
CREATE INDEX idx_services_date_status
  ON services (service_date ASC, start_time ASC, status);

CREATE INDEX idx_assignments_service_pos
  ON service_assignments (service_id, position_id);

CREATE INDEX idx_assignments_profile_status
  ON service_assignments (profile_id, status);

-- Fast double-booking conflict lookup (excludes declined slots)
CREATE INDEX idx_assignments_service_profile_active
  ON service_assignments (service_id, profile_id)
  WHERE status <> 'declined';

-- Blockout overlap check (start_date <= service_date AND end_date >= service_date)
CREATE INDEX idx_blockouts_profile_dates
  ON blockout_dates (profile_id, start_date, end_date);

-- Swaps inbox & single-active-swap invariant
CREATE INDEX idx_swaps_target_pending
  ON swap_requests (target_profile_id, created_at DESC)
  WHERE status = 'pending_peer';

CREATE INDEX idx_swaps_pending_lead
  ON swap_requests (status, created_at ASC)
  WHERE status = 'pending_lead';

CREATE UNIQUE INDEX idx_swaps_active_assignment
  ON swap_requests (assignment_id)
  WHERE status IN ('pending_peer', 'pending_lead');

-- Run-of-Show ordering
CREATE INDEX idx_ros_service_order
  ON run_of_show_items (service_id, sort_order);

-- Song Library tag filter & full-text search
CREATE INDEX idx_songs_tags_gin
  ON songs USING gin (tags);

CREATE INDEX idx_songs_fts_gin
  ON songs USING gin (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(artist, '') || ' ' || coalesce(chordpro_content, ''))
  );

CREATE INDEX idx_song_media_song_order
  ON song_media_links (song_id, sort_order);

-- Unread notification badge & feed
CREATE INDEX idx_notifications_unread
  ON notifications (profile_id, created_at DESC)
  WHERE read_at IS NULL;

-- Supabase Storage Buckets (idempotent; runs cleanly where storage schema exists)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'buckets'
  ) THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES
      ('chord-pdfs', 'chord-pdfs', false, 10485760, ARRAY['application/pdf']),
      ('avatars', 'avatars', true, 2097152, ARRAY['image/png', 'image/jpeg', 'image/webp'])
    ON CONFLICT (id) DO NOTHING;
  END IF;
END;
$$;
