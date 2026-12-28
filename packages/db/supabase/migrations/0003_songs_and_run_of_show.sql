-- 0003_songs_and_run_of_show.sql
-- TACC Worship & Services (PAW): songs library, rehearsal/choreo media & run-of-show timeline.

CREATE TABLE songs (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title             text NOT NULL,
  artist            text,
  default_key       text NOT NULL DEFAULT 'C',
  bpm               integer CHECK (bpm IS NULL OR (bpm >= 30 AND bpm <= 260)),
  time_signature    text NOT NULL DEFAULT '4/4',
  ccli_number       text,
  tags              text[] NOT NULL DEFAULT '{}',
  chordpro_content  text NOT NULL DEFAULT '',
  pdf_storage_path  text,
  notes             text,
  created_by        uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_songs_updated_at
  BEFORE UPDATE ON songs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE song_media_links (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  song_id         uuid NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  provider        media_provider NOT NULL,
  category        media_category NOT NULL DEFAULT 'rehearsal_audio',
  label           text NOT NULL,
  url             text NOT NULL CHECK (url ~* '^https?://'),
  notes           text,
  sort_order      integer NOT NULL DEFAULT 0,
  created_by      uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE run_of_show_items (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id        uuid NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  sort_order        integer NOT NULL,
  item_type         run_item_type NOT NULL DEFAULT 'segment',
  title             text NOT NULL,
  duration_seconds  integer NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  song_id           uuid REFERENCES songs(id) ON DELETE SET NULL,
  song_key_override text,
  assignee_label    text,
  cue_music         text,
  cue_tech          text,
  cue_presentor     text,
  cue_usher         text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (service_id, sort_order)
);

CREATE TRIGGER trg_run_of_show_items_updated_at
  BEFORE UPDATE ON run_of_show_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
