import type { ParsedChordProSong } from './parser';
import { normalizeNoteToSemitone } from './transpose';

const INTERVAL_TO_DEGREE: Record<number, string> = {
  0: '1',
  1: 'b2',
  2: '2',
  3: 'b3',
  4: '3',
  5: '4',
  6: '#4',
  7: '5',
  8: 'b6',
  9: '6',
  10: 'b7',
  11: '7',
};

const CHORD_PARTS_REGEX =
  /^([A-G][#b]?)((?:m|min|maj|dim|aug|sus|add|\+|-|\d|°|ø|\(|\))*)(?:\/([A-G][#b]?))?$/;

export function chordToNashville(chord: string, key: string): string {
  const trimmed = chord.trim();
  if (!trimmed || /^N\.?C\.?$/i.test(trimmed)) return trimmed;

  const keySemi = normalizeNoteToSemitone(key.replace(/m$/, ''));
  if (keySemi === null) return trimmed;

  const match = CHORD_PARTS_REGEX.exec(trimmed);
  if (!match) return trimmed;

  const rootRaw = match[1];
  const quality = match[2] ?? '';
  const bassRaw = match[3];
  if (!rootRaw) return trimmed;

  const rootSemi = normalizeNoteToSemitone(rootRaw);
  if (rootSemi === null) return trimmed;

  const degree = INTERVAL_TO_DEGREE[(rootSemi - keySemi + 12) % 12] ?? rootRaw;

  if (!bassRaw) {
    return `${degree}${quality}`;
  }

  const bassSemi = normalizeNoteToSemitone(bassRaw);
  if (bassSemi === null) return `${degree}${quality}/${bassRaw}`;
  const bassDegree =
    INTERVAL_TO_DEGREE[(bassSemi - keySemi + 12) % 12] ?? bassRaw;
  return `${degree}${quality}/${bassDegree}`;
}

export function songToNashville(
  parsed: ParsedChordProSong,
  key: string,
): ParsedChordProSong {
  return {
    ...parsed,
    lines: parsed.lines.map((line) => {
      if (line.type !== 'lyric' || !line.tokens) return line;
      return {
        ...line,
        tokens: line.tokens.map((token) =>
          token.chord
            ? { ...token, chord: chordToNashville(token.chord, key) }
            : token,
        ),
      };
    }),
  };
}
