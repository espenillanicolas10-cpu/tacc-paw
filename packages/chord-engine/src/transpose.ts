export const CHROMATIC_SHARP = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const;

export const CHROMATIC_FLAT = [
  'C',
  'Db',
  'D',
  'Eb',
  'E',
  'F',
  'Gb',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const;

export const ALL_KEYS = [
  'C',
  'Db',
  'D',
  'Eb',
  'E',
  'F',
  'F#',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const;

const FLAT_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm']);

const NOTE_TO_SEMITONE: Record<string, number> = {
  C: 0,
  'B#': 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  F: 5,
  'E#': 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
  Cb: 11,
};

const CHORD_REGEX =
  /^([A-G][#b]?)((?:m|min|maj|dim|aug|sus|add|\+|-|\d|°|ø|\(|\))*)(?:\/([A-G][#b]?))?$/;

export function normalizeNoteToSemitone(note: string): number | null {
  const trimmed = note.trim();
  if (!trimmed) return null;
  const formatted =
    trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  return NOTE_TO_SEMITONE[formatted] ?? null;
}

export function shouldUseFlats(key: string): boolean {
  const cleaned = key.trim();
  if (!cleaned) return false;
  return FLAT_KEYS.has(cleaned) || cleaned.endsWith('b');
}

export function semitoneDistance(fromKey: string, toKey: string): number {
  const from = normalizeNoteToSemitone(fromKey.replace(/m$/, ''));
  const to = normalizeNoteToSemitone(toKey.replace(/m$/, ''));
  if (from === null || to === null) return 0;
  return (to - from + 12) % 12;
}

export function isChordToken(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (/^N\.?C\.?$/i.test(trimmed)) return true;
  return CHORD_REGEX.test(trimmed);
}

export function transposeChord(
  chord: string,
  semitones: number,
  preferFlats = false,
): string {
  const trimmed = chord.trim();
  if (!trimmed || /^N\.?C\.?$/i.test(trimmed)) {
    return trimmed;
  }

  const match = CHORD_REGEX.exec(trimmed);
  if (!match) return trimmed;

  const rootRaw = match[1];
  const quality = match[2] ?? '';
  const bassRaw = match[3];
  if (!rootRaw) return trimmed;

  const rootSemi = normalizeNoteToSemitone(rootRaw);
  if (rootSemi === null) return trimmed;

  const scale = preferFlats ? CHROMATIC_FLAT : CHROMATIC_SHARP;
  const nextRootIdx = (rootSemi + semitones + 120) % 12;
  const nextRoot = scale[nextRootIdx] ?? rootRaw;

  if (!bassRaw) {
    return `${nextRoot}${quality}`;
  }

  const bassSemi = normalizeNoteToSemitone(bassRaw);
  if (bassSemi === null) {
    return `${nextRoot}${quality}/${bassRaw}`;
  }
  const nextBassIdx = (bassSemi + semitones + 120) % 12;
  const nextBass = scale[nextBassIdx] ?? bassRaw;
  return `${nextRoot}${quality}/${nextBass}`;
}

export function transposeChordPro(
  content: string,
  fromKey: string,
  toKey: string,
): string {
  const delta = semitoneDistance(fromKey, toKey);
  const preferFlats = shouldUseFlats(toKey);

  return content
    .split(/\r?\n/)
    .map((line) => {
      if (/^\{\s*key\s*:/i.test(line.trim())) {
        return `{key: ${toKey}}`;
      }
      return line.replace(/\[([^\]]+)\]/g, (full, inner: string) => {
        if (!isChordToken(inner)) {
          return full;
        }
        return `[${transposeChord(inner, delta, preferFlats)}]`;
      });
    })
    .join('\n');
}
