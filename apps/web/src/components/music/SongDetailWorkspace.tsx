'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ALL_KEYS,
  extractPlainLyrics,
  getCapoPlayedKey,
  parseChordPro,
  songToNashville,
  suggestCapoPositions,
  transposeChordPro,
} from '@paw/chord-engine';
import {
  can,
  pdfDownloadUrlResponseSchema,
  songDetailResponseSchema,
  type MediaCategory,
  type MediaProvider,
  type SongDetail,
} from '@paw/shared';
import { useApp } from '@/components/providers/AppProvider';
import { loadOfflineSnapshot } from '@/lib/offline/db';
import { ChordChartViewer } from './ChordChartViewer';

function getSafeEmbedUrl(provider: MediaProvider, url: string): string | null {
  try {
    const parsed = new URL(url);
    if (provider === 'youtube') {
      const vid =
        parsed.hostname.includes('youtu.be')
          ? parsed.pathname.slice(1)
          : parsed.searchParams.get('v');
      if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
        return `https://www.youtube-nocookie.com/embed/${vid}`;
      }
    }
    if (provider === 'spotify' && parsed.hostname === 'open.spotify.com') {
      return `https://open.spotify.com/embed${parsed.pathname}`;
    }
  } catch {
    return null;
  }
  return null;
}

export function SongDetailWorkspace({
  songId,
  initialKey,
}: {
  songId: string;
  initialKey?: string;
}) {
  const router = useRouter();
  const { actor, me } = useApp();
  const canManage = actor ? can(actor, 'song:manage') : false;

  const [song, setSong] = useState<SongDetail | null>(null);
  const [activeKey, setActiveKey] = useState<string>(initialKey ?? 'C');
  const [capo, setCapo] = useState<number>(0);
  const [viewMode, setViewMode] = useState<'chords' | 'nashville' | 'lyrics'>(
    'chords',
  );
  const [editing, setEditing] = useState(false);
  const [editChordPro, setEditChordPro] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [mediaProvider, setMediaProvider] = useState<MediaProvider>('youtube');
  const [mediaCategory, setMediaCategory] =
    useState<MediaCategory>('rehearsal_audio');
  const [mediaLabel, setMediaLabel] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [notice, setNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadSong = useCallback(async () => {
    if (!actor || actor.status !== 'active') return;
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/songs/${songId}`, { cache: 'no-store' });
      if (!res.ok) {
        setSong(null);
        return;
      }
      const parsed = songDetailResponseSchema.parse(await res.json());
      setSong(parsed.data);
      setActiveKey((prev) => initialKey || (prev === 'C' ? parsed.data.defaultKey : prev));
      setEditChordPro(parsed.data.chordproContent);
      setEditTitle(parsed.data.title);
    } catch {
      const cached = await loadOfflineSnapshot();
      const cachedSong = cached?.songs.find((s) => s.id === songId);
      if (cachedSong) {
        setSong(cachedSong);
        setActiveKey(initialKey || cachedSong.defaultKey);
        setEditChordPro(cachedSong.chordproContent);
        setEditTitle(cachedSong.title);
        setNotice({
          type: 'success',
          text: 'Loaded chord chart from offline cache.',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [actor, songId, initialKey]);

  useEffect(() => {
    void loadSong();
  }, [loadSong, me?.profile.id, me?.profile.role]);

  const renderedSong = useMemo(() => {
    if (!song) return null;
    const targetSoundingKey = activeKey || song.defaultKey;
    const chartKey =
      capo > 0 ? getCapoPlayedKey(targetSoundingKey, capo) : targetSoundingKey;
    const transposedText = transposeChordPro(
      song.chordproContent,
      song.defaultKey,
      chartKey,
    );
    const parsed = parseChordPro(transposedText);
    return viewMode === 'nashville'
      ? songToNashville(parsed, chartKey)
      : parsed;
  }, [song, activeKey, capo, viewMode]);

  const capoSuggestions = useMemo(
    () => (song ? suggestCapoPositions(activeKey || song.defaultKey) : []),
    [song, activeKey],
  );

  async function copyLyricsOnly() {
    if (!song) return;
    const plain = extractPlainLyrics(song.chordproContent, {
      includeSectionHeaders: true,
    });
    try {
      await navigator.clipboard.writeText(plain);
      setNotice({
        type: 'success',
        text: 'Copied clean Lyrics Only (ready for ProPresenter / EasyWorship)!',
      });
    } catch {
      setNotice({ type: 'error', text: 'Clipboard unavailable.' });
    }
  }

  async function saveEdits() {
    if (!song) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/songs/${song.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title: editTitle.trim(),
          chordproContent: editChordPro,
        }),
      });
      if (!res.ok) {
        setNotice({ type: 'error', text: 'Could not save changes.' });
        return;
      }
      setEditing(false);
      setNotice({ type: 'success', text: 'Song chart updated.' });
      await loadSong();
    } finally {
      setBusy(false);
    }
  }

  async function deleteSong() {
    if (!song) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/songs/${song.id}`, { method: 'DELETE' });
      if (res.ok) {
        router.push('/songs');
      }
    } finally {
      setBusy(false);
    }
  }

  async function addMedia(event: FormEvent) {
    event.preventDefault();
    if (!song) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/songs/${song.id}/media`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          provider: mediaProvider,
          category: mediaCategory,
          label: mediaLabel.trim(),
          url: mediaUrl.trim(),
        }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        setNotice({
          type: 'error',
          text: body.error?.message ?? 'Failed to add media link.',
        });
        return;
      }
      setMediaLabel('');
      setMediaUrl('');
      setNotice({ type: 'success', text: 'Added rehearsal/choreo media link.' });
      await loadSong();
    } finally {
      setBusy(false);
    }
  }

  async function removeMedia(mediaId: string) {
    if (!song) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/songs/${song.id}/media/${mediaId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setNotice({ type: 'success', text: 'Removed media link.' });
        await loadSong();
      }
    } finally {
      setBusy(false);
    }
  }

  async function openPdfChart() {
    if (!song) return;
    const res = await fetch(`/api/v1/songs/${song.id}/pdf-download-url`);
    if (!res.ok) return;
    const parsed = pdfDownloadUrlResponseSchema.parse(await res.json());
    setNotice({
      type: 'success',
      text: `PDF ready (signed demo URL): ${parsed.data.storagePath}`,
    });
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-8 text-sm text-[var(--tacc-text-muted)]">
        Loading chord chart...
      </div>
    );
  }

  if (!song || !renderedSong) {
    return (
      <div className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-8 text-center">
        <p className="text-sm text-[var(--tacc-text-muted)]">Song not found.</p>
        <Link
          href="/songs"
          className="mt-4 inline-flex rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214]"
        >
          Back to Songs
        </Link>
      </div>
    );
  }

  const playedKey = capo > 0 ? getCapoPlayedKey(activeKey, capo) : activeKey;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/songs"
          className="text-xs font-medium text-[var(--tacc-text-muted)] hover:text-[#F15A24]"
        >
          ← Back to Song Library
        </Link>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void copyLyricsOnly()}
            className="rounded-lg bg-[#FBB03B] px-3 py-1.5 text-xs font-semibold text-[#121214] hover:bg-[#F15A24]"
          >
            Copy Lyrics Only (Presentors)
          </button>
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                className="rounded-lg border border-[var(--tacc-border)] px-3 py-1.5 text-xs font-medium hover:border-[#F15A24]"
              >
                {editing ? 'Cancel Edit' : 'Edit Chart'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void deleteSong()}
                className="rounded-lg border border-[#E52521]/40 px-3 py-1.5 text-xs font-medium text-[#E52521] hover:bg-[#E52521]/10"
              >
                Delete
              </button>
            </>
          )}
        </div>
      </div>

      <header className="rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-6">
        <h1 className="text-2xl font-bold sm:text-3xl">{song.title}</h1>
        <p className="mt-1 text-sm text-[var(--tacc-text-muted)]">
          {song.artist ?? 'Unlisted Artist'} · Default Key:{' '}
          <strong className="text-[#F15A24]">{song.defaultKey}</strong>
          {song.bpm ? ` · ${song.bpm} BPM` : ''} · {song.timeSignature}
        </p>

        {/* Key Transposition, Mode & Capo Controls */}
        <div className="mt-5 flex flex-col gap-3 border-t border-[var(--tacc-border)] pt-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-2 text-xs font-semibold text-[var(--tacc-text-muted)]">
              Key:
            </span>
            {ALL_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveKey(key)}
                className={`rounded-md px-2.5 py-1 font-mono text-xs font-bold transition ${
                  activeKey === key
                    ? 'bg-[#F15A24] text-[#121214]'
                    : 'border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] hover:border-[#F15A24]'
                }`}
              >
                {key}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1.5">
              {(
                [
                  { key: 'chords', label: 'Chords' },
                  { key: 'nashville', label: 'Nashville #' },
                  { key: 'lyrics', label: 'Lyrics Only' },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setViewMode(item.key)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                    viewMode === item.key
                      ? 'bg-[#FBB03B] text-[#121214]'
                      : 'border border-[var(--tacc-border)] text-[var(--tacc-text-muted)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-xs">
              <label className="font-medium text-[var(--tacc-text-muted)]">
                Capo:
              </label>
              <select
                value={capo}
                onChange={(e) => setCapo(Number(e.target.value))}
                className="rounded border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-2 py-1 text-xs"
              >
                <option value={0}>Off (Sounding {activeKey})</option>
                {[1, 2, 3, 4, 5, 6, 7].map((fret) => (
                  <option key={fret} value={fret}>
                    Capo {fret} (Play {getCapoPlayedKey(activeKey, fret)})
                  </option>
                ))}
              </select>
              {capoSuggestions[0] && capo === 0 && (
                <span className="text-[11px] text-[#FBB03B]">
                  Tip: Capo {capoSuggestions[0].capo} → Play{' '}
                  {capoSuggestions[0].playedKey}
                </span>
              )}
              {capo > 0 && (
                <span className="font-semibold text-[#F15A24]">
                  Showing {playedKey} shapes
                </span>
              )}
            </div>
          </div>
        </div>
      </header>

      {notice && (
        <div
          role="status"
          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-sm ${
            notice.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
              : 'border-[#E52521]/40 bg-[#E52521]/10 text-[#E52521]'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-6 lg:col-span-2">
          {editing ? (
            <div className="flex flex-col gap-3">
              <input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm font-bold"
              />
              <textarea
                rows={16}
                value={editChordPro}
                onChange={(e) => setEditChordPro(e.target.value)}
                className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] p-3 font-mono text-xs"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void saveEdits()}
                  className="rounded-lg bg-[#F15A24] px-4 py-2 text-xs font-semibold text-[#121214]"
                >
                  Save Chart
                </button>
              </div>
            </div>
          ) : (
            <ChordChartViewer song={renderedSong} mode={viewMode} />
          )}
        </section>

        <aside className="flex flex-col gap-4">
          {song.hasPdf && (
            <div className="rounded-xl border border-emerald-500/30 bg-[var(--tacc-surface)] p-4">
              <h2 className="text-sm font-bold">PDF Chord Sheet</h2>
              <p className="mt-1 truncate text-xs text-[var(--tacc-text-muted)]">
                {song.pdfStoragePath}
              </p>
              <button
                type="button"
                onClick={() => void openPdfChart()}
                className="mt-3 w-full rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/25"
              >
                Download PDF Chart
              </button>
            </div>
          )}

          <div className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-4">
            <h2 className="text-sm font-bold">
              Rehearsal &amp; Choreography Media
            </h2>
            <div className="mt-3 flex flex-col gap-3">
              {song.mediaLinks.length === 0 ? (
                <p className="text-xs text-[var(--tacc-text-muted)]">
                  No rehearsal or dance links attached yet.
                </p>
              ) : (
                song.mediaLinks.map((media) => {
                  const embedUrl = getSafeEmbedUrl(media.provider, media.url);
                  return (
                    <div
                      key={media.id}
                      className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/60 p-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-bold text-[#FBB03B] uppercase">
                            {media.category.replace('_', ' ')} · {media.provider}
                          </span>
                          <p className="mt-0.5 font-semibold">{media.label}</p>
                        </div>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => void removeMedia(media.id)}
                            className="text-[11px] text-[#E52521] hover:underline"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      {embedUrl && (
                        <iframe
                          src={embedUrl}
                          title={media.label}
                          loading="lazy"
                          allow="encrypted-media"
                          className={`mt-2 w-full rounded-md border border-[var(--tacc-border)] ${
                            media.provider === 'spotify' ? 'h-20' : 'aspect-video'
                          }`}
                        />
                      )}
                      <a
                        href={media.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-block font-medium text-[#F15A24] hover:underline"
                      >
                        Open link ↗
                      </a>
                    </div>
                  );
                })
              )}
            </div>

            {canManage && (
              <form
                onSubmit={(e) => void addMedia(e)}
                className="mt-4 flex flex-col gap-2 border-t border-[var(--tacc-border)] pt-4 text-xs"
              >
                <p className="font-semibold">Attach Media Link</p>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={mediaProvider}
                    onChange={(e) =>
                      setMediaProvider(e.target.value as MediaProvider)
                    }
                    className="rounded border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-2 py-1.5"
                  >
                    <option value="youtube">YouTube</option>
                    <option value="spotify">Spotify</option>
                    <option value="google_drive">Google Drive</option>
                    <option value="other">Other</option>
                  </select>
                  <select
                    value={mediaCategory}
                    onChange={(e) =>
                      setMediaCategory(e.target.value as MediaCategory)
                    }
                    className="rounded border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-2 py-1.5"
                  >
                    <option value="rehearsal_audio">Rehearsal Audio</option>
                    <option value="dance_choreo">Dance Choreo</option>
                    <option value="reference_track">Reference Track</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <input
                  required
                  value={mediaLabel}
                  onChange={(e) => setMediaLabel(e.target.value)}
                  placeholder="Label (e.g., Dance Guide)"
                  className="rounded border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-2 py-1.5"
                />
                <input
                  required
                  type="url"
                  value={mediaUrl}
                  onChange={(e) => setMediaUrl(e.target.value)}
                  placeholder="https://..."
                  className="rounded border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-2 py-1.5"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-[#F15A24] px-3 py-1.5 font-semibold text-[#121214] hover:bg-[#FBB03B]"
                >
                  Add Link
                </button>
              </form>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
