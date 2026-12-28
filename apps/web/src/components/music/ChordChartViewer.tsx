'use client';

import type { ParsedChordProSong } from '@paw/chord-engine';

interface ChordChartViewerProps {
  song: ParsedChordProSong;
  mode: 'chords' | 'nashville' | 'lyrics';
}

export function ChordChartViewer({ song, mode }: ChordChartViewerProps) {
  return (
    <div className="flex flex-col gap-1 font-sans text-sm leading-relaxed">
      {song.lines.map((line, lineIdx) => {
        if (line.type === 'directive') return null;

        if (line.type === 'blank') {
          return <div key={lineIdx} className="h-3" />;
        }

        if (line.type === 'section') {
          return (
            <h3
              key={lineIdx}
              className="mt-3 text-xs font-bold tracking-wider text-[#FBB03B] uppercase"
            >
              {line.sectionLabel}
            </h3>
          );
        }

        if (mode === 'lyrics') {
          const text = (line.tokens ?? []).map((t) => t.lyric).join('');
          if (!text.trim()) return null;
          return (
            <p key={lineIdx} className="text-[15px] text-[var(--tacc-text)]">
              {text}
            </p>
          );
        }

        return (
          <div
            key={lineIdx}
            className="flex flex-wrap items-end gap-x-0.5 py-0.5 font-mono"
          >
            {(line.tokens ?? []).map((token, tokIdx) => (
              <span key={tokIdx} className="inline-flex flex-col leading-tight">
                <span className="min-h-[1rem] pr-1 text-xs font-bold text-[#F15A24]">
                  {token.chord ?? '\u00A0'}
                </span>
                <span className="whitespace-pre text-sm text-[var(--tacc-text)]">
                  {token.lyric || '\u00A0'}
                </span>
              </span>
            ))}
          </div>
        );
      })}
    </div>
  );
}
