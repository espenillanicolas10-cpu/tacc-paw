'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type FormEvent } from 'react';
import { ALL_KEYS, parseChordPro } from '@paw/chord-engine';
import { can, songDetailResponseSchema } from '@paw/shared';
import { ChordChartViewer } from '@/components/music/ChordChartViewer';
import { useApp } from '@/components/providers/AppProvider';

const STARTER_CHORDPRO = `{title: New Worship Song}
{key: G}
{bpm: 74}

[Verse 1]
[G]Line one goes [D/F#]here
[Em7]Line two goes [C]here

[Chorus]
[G]Chorus melody [D]starts on [C]one`;

export default function NewSongPage() {
  const router = useRouter();
  const { actor } = useApp();
  const canManage = actor ? can(actor, 'song:manage') : false;

  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [defaultKey, setDefaultKey] = useState('G');
  const [bpm, setBpm] = useState('74');
  const [timeSignature, setTimeSignature] = useState('4/4');
  const [tagsText, setTagsText] = useState('worship');
  const [chordproContent, setChordproContent] = useState(STARTER_CHORDPRO);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const preview = useMemo(
    () => parseChordPro(chordproContent),
    [chordproContent],
  );

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const res = await fetch('/api/v1/songs', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          artist: artist.trim() || null,
          defaultKey,
          bpm: bpm ? Number(bpm) : null,
          timeSignature,
          tags,
          chordproContent,
        }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        setError(body.error?.message ?? 'Could not save song.');
        return;
      }
      const parsed = songDetailResponseSchema.parse(body);
      router.push(`/songs/${parsed.data.id}`);
    } finally {
      setBusy(false);
    }
  }

  if (!canManage) {
    return (
      <div className="rounded-xl border border-[#E52521]/40 bg-[var(--tacc-surface)] p-8 text-center">
        <p className="text-sm text-[#E52521]">
          Only Music Team Leads and Ministry Admins can add songs.
        </p>
        <Link
          href="/songs"
          className="mt-4 inline-flex rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-sm"
        >
          Back to Song Library
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <Link
        href="/songs"
        className="text-xs font-medium text-[var(--tacc-text-muted)] hover:text-[#F15A24]"
      >
        ← Back to Song Library
      </Link>

      <h1 className="text-2xl font-bold">Add Song (ChordPro Composer)</h1>

      {error && (
        <div className="rounded-lg border border-[#E52521]/40 bg-[#E52521]/10 px-4 py-2 text-sm text-[#E52521]">
          {error}
        </div>
      )}

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="grid gap-5 lg:grid-cols-2"
      >
        <div className="flex flex-col gap-3 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-medium sm:col-span-2">
              Song Title
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Ignite Our Hearts"
                className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium sm:col-span-2">
              Artist / Composer (Optional)
              <input
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                placeholder="TACC Worship"
                className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium">
              Default Key
              <select
                value={defaultKey}
                onChange={(e) => setDefaultKey(e.target.value)}
                className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
              >
                {ALL_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {key}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium">
              BPM
              <input
                type="number"
                min={30}
                max={260}
                value={bpm}
                onChange={(e) => setBpm(e.target.value)}
                className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium">
              Time Signature
              <input
                value={timeSignature}
                onChange={(e) => setTimeSignature(e.target.value)}
                className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium">
              Tags (comma separated)
              <input
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="praise, upbeat, opener"
                className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1 text-xs font-medium">
            ChordPro Content
            <textarea
              rows={14}
              value={chordproContent}
              onChange={(e) => setChordproContent(e.target.value)}
              className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] p-3 font-mono text-xs leading-relaxed"
            />
          </label>

          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-[#F15A24] px-4 py-2.5 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B] disabled:opacity-50"
          >
            Save Song
          </button>
        </div>

        <div className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5">
          <h2 className="mb-3 text-xs font-bold tracking-wider text-[#FBB03B] uppercase">
            Live ChordPro Preview
          </h2>
          <ChordChartViewer song={preview} mode="chords" />
        </div>
      </form>
    </div>
  );
}
