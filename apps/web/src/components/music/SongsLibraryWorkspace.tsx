'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ALL_KEYS } from '@paw/chord-engine';
import {
  can,
  songsListResponseSchema,
  type SongsListData,
} from '@paw/shared';
import { useApp } from '@/components/providers/AppProvider';
import { loadOfflineSnapshot } from '@/lib/offline/db';

export function SongsLibraryWorkspace() {
  const { actor, me } = useApp();
  const canManage = actor ? can(actor, 'song:manage') : false;

  const [data, setData] = useState<SongsListData>({
    items: [],
    total: 0,
    availableTags: [],
  });
  const [search, setSearch] = useState('');
  const [selectedKey, setSelectedKey] = useState('');
  const [selectedTag, setSelectedTag] = useState('');
  const [loading, setLoading] = useState(true);

  const loadSongs = useCallback(async () => {
    if (!actor || actor.status !== 'active') return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (selectedKey) params.set('key', selectedKey);
      if (selectedTag) params.set('tag', selectedTag);
      const qs = params.toString();
      const res = await fetch(`/api/v1/songs${qs ? `?${qs}` : ''}`, {
        cache: 'no-store',
      });
      if (!res.ok) return;
      setData(songsListResponseSchema.parse(await res.json()).data);
    } catch {
      const cached = await loadOfflineSnapshot();
      if (cached) {
        const tagSet = new Set<string>();
        cached.songs.forEach((s) => s.tags.forEach((t) => tagSet.add(t)));
        setData({
          items: cached.songs,
          total: cached.songs.length,
          availableTags: Array.from(tagSet).sort(),
        });
      }
    } finally {
      setLoading(false);
    }
  }, [actor, search, selectedKey, selectedTag]);

  useEffect(() => {
    void loadSongs();
  }, [loadSongs, me?.profile.id, me?.profile.role]);

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-semibold tracking-wider text-[#FBB03B] uppercase">
            Slice 4 · Music &amp; Rehearsal Hub
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Song Library &amp; Chord Charts
          </h1>
          <p className="mt-1 text-sm text-[var(--tacc-text-muted)]">
            ChordPro charts with live key transposition, Capo/Nashville toggle,
            1-click Presentor lyrics copy, and rehearsal/choreography links.
          </p>
        </div>
        {canManage && (
          <Link
            href="/songs/new"
            className="rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B]"
          >
            + Add Song
          </Link>
        )}
      </header>

      <div className="flex flex-col gap-3 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, artist, or lyrics..."
            className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm sm:col-span-2"
          />
          <select
            value={selectedKey}
            onChange={(e) => setSelectedKey(e.target.value)}
            className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
          >
            <option value="">All Keys</option>
            {ALL_KEYS.map((key) => (
              <option key={key} value={key}>
                Key of {key}
              </option>
            ))}
          </select>
        </div>

        {data.availableTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedTag('')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                selectedTag === ''
                  ? 'bg-[#F15A24] text-[#121214]'
                  : 'border border-[var(--tacc-border)] text-[var(--tacc-text-muted)]'
              }`}
            >
              All Tags
            </button>
            {data.availableTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setSelectedTag(tag === selectedTag ? '' : tag)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  selectedTag === tag
                    ? 'bg-[#FBB03B] text-[#121214]'
                    : 'border border-[var(--tacc-border)] text-[var(--tacc-text-muted)]'
                }`}
              >
                #{tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <div className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-8 text-sm text-[var(--tacc-text-muted)]">
          Loading songs...
        </div>
      ) : data.items.length === 0 ? (
        <div className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-8 text-center text-sm text-[var(--tacc-text-muted)]">
          No songs match your filters.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {data.items.map((song) => (
            <Link
              key={song.id}
              href={`/songs/${song.id}`}
              className="group flex flex-col gap-3 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5 transition hover:border-[#F15A24]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="truncate font-bold group-hover:text-[#F15A24]">
                    {song.title}
                  </h2>
                  <p className="truncate text-xs text-[var(--tacc-text-muted)]">
                    {song.artist ?? 'Original / Unlisted'}
                  </p>
                </div>
                <span className="shrink-0 rounded-lg bg-[#F15A24]/15 px-2.5 py-1 font-mono text-xs font-bold text-[#F15A24]">
                  {song.defaultKey}
                </span>
              </div>

              <div className="flex flex-wrap gap-2 text-xs text-[var(--tacc-text-muted)]">
                {song.bpm && <span>{song.bpm} BPM</span>}
                <span>{song.timeSignature}</span>
                {song.mediaCount > 0 && (
                  <span className="text-[#FBB03B]">
                    {song.mediaCount} media
                  </span>
                )}
                {song.hasPdf && <span className="text-emerald-400">PDF</span>}
              </div>

              {song.tags.length > 0 && (
                <div className="mt-auto flex flex-wrap gap-1.5">
                  {song.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-2 py-0.5 text-[11px]"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
