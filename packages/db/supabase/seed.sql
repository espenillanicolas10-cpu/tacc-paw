-- TACC Worship & Services (PAW) — Idempotent Seed Data
-- Preloads the 3 teams, 17 customizable positions, 3 service templates & 3 starter songs.

-- 1. Teams
INSERT INTO teams (id, slug, name, description, sort_order) VALUES
  ('10000000-0000-4000-8000-000000000001', 'music', 'Music Team', 'Musicians, singers, and dance ministry leading congregational worship.', 1),
  ('10000000-0000-4000-8000-000000000002', 'production', 'Production Team', 'Audio, lighting, camera/livestream tech, and slides/lyrics presentors.', 2),
  ('10000000-0000-4000-8000-000000000003', 'ushering', 'Ushering Team', 'Hospitality, sanctuary seating, entrance greeting, and offering support.', 3)
ON CONFLICT (slug) DO NOTHING;

-- 2. Default Customizable Positions (17 total)
INSERT INTO positions (id, team_id, category, name, sort_order) VALUES
  -- Music -> Musician (5)
  ('11000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Musician', 'Keys', 1),
  ('11000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Musician', 'Drums', 2),
  ('11000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'Musician', 'Acoustic Guitar', 3),
  ('11000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'Musician', 'Electric Guitar', 4),
  ('11000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', 'Musician', 'Bass', 5),
  -- Music -> Singer (2)
  ('11000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000001', 'Singer', 'Worship Leader', 6),
  ('11000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000001', 'Singer', 'Backup Vocalist', 7),
  -- Music -> Dancer (2)
  ('11000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000001', 'Dancer', 'Choreo Lead', 8),
  ('11000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000001', 'Dancer', 'Dancer', 9),
  -- Production -> Tech (3)
  ('12000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 'Tech', 'FOH Sound', 1),
  ('12000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'Tech', 'Lights', 2),
  ('12000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', 'Tech', 'Camera & Livestream', 3),
  -- Production -> Presentors (1)
  ('12000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000002', 'Presentors', 'Slides & Lyrics Operator', 4),
  -- Ushering -> Ushering (4)
  ('13000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'Ushering', 'Head Usher', 1),
  ('13000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000003', 'Ushering', 'Entrance & Greeter', 2),
  ('13000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003', 'Ushering', 'Sanctuary & Seating', 3),
  ('13000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000003', 'Ushering', 'Offering & Communion', 4)
ON CONFLICT (team_id, category, name) DO NOTHING;

-- 3. Service Templates (3)
INSERT INTO service_templates (id, name, description, default_start) VALUES
  ('30000000-0000-4000-8000-000000000001', 'Standard Sunday Service', 'Default Sunday worship flow with praise, sermon, offering, and closing song.', '09:00'),
  ('30000000-0000-4000-8000-000000000002', 'Communion Sunday', 'First-Sunday template including Lord''s Table preparation and communion cues.', '09:00'),
  ('30000000-0000-4000-8000-000000000003', 'Youth / Worship Night', 'Extended worship set, ministry response, and creative dance showcase.', '18:00')
ON CONFLICT (name) DO NOTHING;

INSERT INTO service_template_items (template_id, sort_order, item_type, title, duration_seconds, assignee_label, cue_music, cue_tech, cue_presentor, cue_usher) VALUES
  ('30000000-0000-4000-8000-000000000001', 1, 'segment', 'Pre-Service Countdown & Welcome', 300, 'Host', 'Soft pad in G', 'House 60%, BGM fade', '5-min countdown video', 'Doors open, greet at lobby'),
  ('30000000-0000-4000-8000-000000000001', 2, 'song', 'Opening Praise Song', 300, 'Worship Leader', 'Full band upbeat', 'Stage bright warm amber', 'Praise lyrics deck', 'Guide latecomers to rear rows'),
  ('30000000-0000-4000-8000-000000000001', 3, 'song', 'Worship Set Song 2', 360, 'Worship Leader', 'Dynamic build into bridge', 'Dim house to 20%', 'Keep lower-thirds clear', 'Hold doors during prayer'),
  ('30000000-0000-4000-8000-000000000001', 4, 'segment', 'Announcements & Offering', 420, 'Host', 'Acoustic bed', 'Handheld 1 live', 'Announcements loop', 'Prep offering baskets'),
  ('30000000-0000-4000-8000-000000000001', 5, 'segment', 'Sermon / Word', 2400, 'Pastor', 'Keys on standby', 'Pulpit mic + record stream', 'Scripture slides', 'Assist sanctuary seating'),
  ('30000000-0000-4000-8000-000000000001', 6, 'song', 'Response & Closing Song', 360, 'Worship Leader', 'Swell pad then full band', 'Warm stage wash', 'Closing lyrics + benediction', 'Reset exits for dismissal'),
  ('30000000-0000-4000-8000-000000000002', 1, 'segment', 'Communion Prep & Call to Worship', 300, 'Host', 'Gentle piano instrumental', 'Stage warm low', 'Communion scripture', 'Stage communion trays at aisles'),
  ('30000000-0000-4000-8000-000000000002', 2, 'segment', 'Serving of the Lord''s Table', 600, 'Pastor', 'Reverent acoustic + strings', 'Soft amber lighting', 'Quiet reflection slide', 'Serve elements row by row'),
  ('30000000-0000-4000-8000-000000000003', 1, 'song', 'Extended Worship Set', 1200, 'Worship Leader', 'Full band + dance choreography', 'Dynamic lighting cues', 'Full-screen worship lyrics', 'Clear front aisle for ministry')
ON CONFLICT (template_id, sort_order) DO NOTHING;

-- 4. Starter Worship Songs (3)
INSERT INTO songs (id, title, artist, default_key, bpm, time_signature, tags, chordpro_content, notes) VALUES
  (
    '40000000-0000-4000-8000-000000000001',
    'Flame of Your Grace',
    'TACC Worship (Sample)',
    'G',
    126,
    '4/4',
    ARRAY['praise', 'upbeat', 'opener'],
    E'{title: Flame of Your Grace}\n{key: G}\n{bpm: 126}\n\n[Verse 1]\n[G]We gather here with [D/F#]open hearts\n[Em7]Ready for Your [C]light to shine\n\n[Chorus]\n[G]Light the fire [D]deep within us\n[Em7]Lead us forward [C]by Your grace',
    'Sample starter song for testing ChordPro transposition and Presentor lyrics copy.'
  ),
  (
    '40000000-0000-4000-8000-000000000002',
    'Steady Anchor',
    'TACC Worship (Sample)',
    'D',
    72,
    '4/4',
    ARRAY['worship', 'reflection', 'communion'],
    E'{title: Steady Anchor}\n{key: D}\n{bpm: 72}\n\n[Verse 1]\n[D]Through every storm You [A/C#]hold me fast\n[Bm7]My peace is anchored [G]in Your love\n\n[Chorus]\n[G]You are [D]faithful, [A]You are [Bm7]good\n[G]My steady [D]anchor [A]evermore',
    'Ideal for communion and ministry response moments.'
  ),
  (
    '40000000-0000-4000-8000-000000000003',
    'Rise and Praise',
    'TACC Worship (Sample)',
    'A',
    132,
    '4/4',
    ARRAY['praise', 'dance', 'youth'],
    E'{title: Rise and Praise}\n{key: A}\n{bpm: 132}\n\n[Verse 1]\n[A]Lift your voice a[E/G#]cross this room\n[F#m7]Joy has come and [D]fear is gone\n\n[Chorus]\n[A]Rise and praise the [E]Living King\n[F#m7]Every heart and [D]soul will sing',
    'Includes sample dance choreography reference link.'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO song_media_links (id, song_id, provider, category, label, url, notes, sort_order) VALUES
  ('41000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'youtube', 'rehearsal_audio', 'Rehearsal Guide Video (Sample)', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'Replace with team rehearsal recording', 1),
  ('41000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000002', 'spotify', 'reference_track', 'Reference Track (Sample)', 'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT', 'Replace with preferred worship recording', 1),
  ('41000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000003', 'google_drive', 'dance_choreo', 'Dance Choreography Reference (Sample)', 'https://drive.google.com/drive/folders/sample-choreo', 'Choreo Lead breakdown for Youth Night', 1)
ON CONFLICT (id) DO NOTHING;
