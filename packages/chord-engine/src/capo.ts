import type { MusicalKey } from './parser';
import {
  CHROMATIC_FLAT,
  CHROMATIC_SHARP,
  normalizeNoteToSemitone,
  shouldUseFlats,
} from './transpose';

const FRIENDLY_GUITAR_KEYS = new Set<string>(['G', 'C', 'D', 'E', 'A']);

export function getCapoPlayedKey(
  soundingKey: string,
  capoFret: number,
): MusicalKey {
  const semi = normalizeNoteToSemitone(soundingKey.replace(/m$/, ''));
  if (semi === null) return soundingKey as MusicalKey;
  const playedIdx = (semi - capoFret + 120) % 12;
  const scale = shouldUseFlats(soundingKey) ? CHROMATIC_FLAT : CHROMATIC_SHARP;
  return (scale[playedIdx] ?? 'C') as MusicalKey;
}

export function suggestCapoPositions(
  soundingKey: string,
): Array<{ capo: number; playedKey: MusicalKey }> {
  const suggestions: Array<{ capo: number; playedKey: MusicalKey }> = [];
  for (let capo = 1; capo <= 7; capo += 1) {
    const playedKey = getCapoPlayedKey(soundingKey, capo);
    if (FRIENDLY_GUITAR_KEYS.has(playedKey)) {
      suggestions.push({ capo, playedKey });
    }
  }
  return suggestions;
}
