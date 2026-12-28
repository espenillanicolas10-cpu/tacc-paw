-- 0002_scheduling_and_swaps.sql
-- TACC Worship & Services (PAW): templates, services, assignments, blockouts & swap requests.

CREATE TABLE service_templates (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name            text NOT NULL UNIQUE,
  description     text,
  default_start   time,
  created_by      uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_service_templates_updated_at
  BEFORE UPDATE ON service_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE service_template_items (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id       uuid NOT NULL REFERENCES service_templates(id) ON DELETE CASCADE,
  sort_order        integer NOT NULL,
  item_type         run_item_type NOT NULL DEFAULT 'segment',
  title             text NOT NULL,
  duration_seconds  integer NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  assignee_label    text,
  cue_music         text,
  cue_tech          text,
  cue_presentor     text,
  cue_usher         text,
  UNIQUE (template_id, sort_order)
);

CREATE TABLE services (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title             text NOT NULL,
  service_type      text NOT NULL DEFAULT 'Sunday Service',
  service_date      date NOT NULL,
  start_time        time NOT NULL,
  end_time          time,
  location          text NOT NULL DEFAULT 'Main Sanctuary',
  rehearsal_at      timestamptz,
  rehearsal_notes   text,
  theme_notes       text,
  status            service_status NOT NULL DEFAULT 'draft',
  template_id       uuid REFERENCES service_templates(id) ON DELETE SET NULL,
  created_by        uuid REFERENCES profiles(id) ON DELETE SET NULL,
  published_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time IS NULL OR end_time > start_time)
);

CREATE TRIGGER trg_services_updated_at
  BEFORE UPDATE ON services
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE service_assignments (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id        uuid NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  position_id       uuid NOT NULL REFERENCES positions(id) ON DELETE RESTRICT,
  profile_id        uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status            assignment_status NOT NULL DEFAULT 'pending',
  notes             text,
  decline_reason    text,
  conflict_override boolean NOT NULL DEFAULT false,
  assigned_by       uuid REFERENCES profiles(id) ON DELETE SET NULL,
  responded_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (service_id, position_id, profile_id)
);

CREATE TRIGGER trg_service_assignments_updated_at
  BEFORE UPDATE ON service_assignments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE blockout_dates (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  start_date      date NOT NULL,
  end_date        date NOT NULL,
  reason          text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);

CREATE TABLE swap_requests (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id     uuid NOT NULL REFERENCES service_assignments(id) ON DELETE CASCADE,
  requester_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  target_profile_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status            swap_status NOT NULL DEFAULT 'pending_peer',
  reason            text,
  peer_note         text,
  peer_responded_at timestamptz,
  lead_reviewer_id  uuid REFERENCES profiles(id) ON DELETE SET NULL,
  lead_note         text,
  lead_reviewed_at  timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (requester_id <> target_profile_id)
);

CREATE TRIGGER trg_swap_requests_updated_at
  BEFORE UPDATE ON swap_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
