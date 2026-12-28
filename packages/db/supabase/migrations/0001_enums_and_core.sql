-- 0001_enums_and_core.sql
-- TACC Worship & Services (PAW): enums, core identity, teams & customizable positions.

CREATE TYPE ministry_role AS ENUM ('ministry_admin', 'team_lead', 'member');
CREATE TYPE account_status AS ENUM ('pending_approval', 'active', 'suspended');
CREATE TYPE team_slug AS ENUM ('music', 'production', 'ushering');
CREATE TYPE service_status AS ENUM ('draft', 'published', 'completed', 'cancelled');
CREATE TYPE assignment_status AS ENUM ('pending', 'confirmed', 'declined', 'swap_requested');
CREATE TYPE swap_status AS ENUM ('pending_peer', 'pending_lead', 'approved', 'rejected', 'cancelled');
CREATE TYPE run_item_type AS ENUM ('song', 'segment', 'header');
CREATE TYPE media_provider AS ENUM ('youtube', 'spotify', 'google_drive', 'pdf_upload', 'other');
CREATE TYPE media_category AS ENUM ('rehearsal_audio', 'dance_choreo', 'reference_track', 'chord_pdf', 'other');
CREATE TYPE notification_type AS ENUM (
  'assignment_created',
  'assignment_updated',
  'assignment_declined',
  'swap_requested',
  'swap_peer_accepted',
  'swap_peer_declined',
  'swap_lead_approved',
  'swap_lead_rejected',
  'member_pending_approval',
  'member_approved',
  'service_reminder'
);

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TABLE profiles (
  id              uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email           text NOT NULL UNIQUE,
  full_name       text NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  phone           text,
  avatar_url      text,
  role            ministry_role NOT NULL DEFAULT 'member',
  status          account_status NOT NULL DEFAULT 'pending_approval',
  preferred_theme text NOT NULL DEFAULT 'dark' CHECK (preferred_theme IN ('dark', 'light')),
  email_alerts    boolean NOT NULL DEFAULT true,
  push_alerts     boolean NOT NULL DEFAULT true,
  approved_by     uuid REFERENCES profiles(id) ON DELETE SET NULL,
  approved_at     timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE invites (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token           text NOT NULL UNIQUE,
  email           text,
  assigned_role   ministry_role NOT NULL DEFAULT 'member',
  notes           text,
  created_by      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  expires_at      timestamptz NOT NULL,
  used_by         uuid REFERENCES profiles(id) ON DELETE SET NULL,
  used_at         timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at > created_at)
);

CREATE TABLE teams (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug            team_slug NOT NULL UNIQUE,
  name            text NOT NULL UNIQUE,
  description     text,
  sort_order      integer NOT NULL DEFAULT 0,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE team_leads (
  team_id         uuid NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  profile_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  assigned_by     uuid REFERENCES profiles(id) ON DELETE SET NULL,
  assigned_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (team_id, profile_id)
);

CREATE TABLE positions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id         uuid NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  category        text NOT NULL,
  name            text NOT NULL,
  sort_order      integer NOT NULL DEFAULT 0,
  is_active       boolean NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (team_id, category, name)
);

CREATE TRIGGER trg_positions_updated_at
  BEFORE UPDATE ON positions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE member_positions (
  profile_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  position_id     uuid NOT NULL REFERENCES positions(id) ON DELETE CASCADE,
  is_primary      boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, position_id)
);
