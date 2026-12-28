import { describe, expect, it } from 'vitest';
import {
  chordToNashville,
  extractPlainLyrics,
  getCapoPlayedKey,
  parseChordPro,
  songToNashville,
  suggestCapoPositions,
  transposeChord,
  transposeChordPro,
} from '../index';

const SAMPLE_SONG = `{title: Flame of Your Grace}
{key: G}
{bpm: 126}

[Verse 1]
[G]We gather here with [D/F#]open hearts
[Em7]Ready for Your [C]light to shine

[Chorus]
[G]Light the fire [D]deep within us
[Em7]Lead us forward [C]by Your grace`;

describe('@paw/chord-engine', () => {
  it('parses directives, sections, and inline chord tokens', () => {
    const parsed = parseChordPro(SAMPLE_SONG);
    expect(parsed.title).toBe('Flame of Your Grace');
    expect(parsed.key).toBe('G');
    expect(parsed.bpm).toBe(126);

    const sections = parsed.lines.filter((l) => l.type === 'section');
    expect(sections.map((s) => s.sectionLabel)).toEqual(['Verse 1', 'Chorus']);

    const firstLyric = parsed.lines.find((l) => l.type === 'lyric');
    expect(firstLyric?.tokens?.[0]?.chord).toBe('G');
    expect(firstLyric?.tokens?.[1]?.chord).toBe('D/F#');
  });

  it('transposes chords and slash basses accurately with sharp/flat preference', () => {
    expect(transposeChord('G', 2)).toBe('A');
    expect(transposeChord('D/F#', 2)).toBe('E/G#');
    expect(transposeChord('G', 3, true)).toBe('Bb');
    expect(transposeChord('D/F#', 3, true)).toBe('F/A');
    expect(transposeChord('N.C.', 5)).toBe('N.C.');

    const transposed = transposeChordPro(SAMPLE_SONG, 'G', 'Bb');
    expect(transposed).toContain('{key: Bb}');
    expect(transposed).toContain('[Bb]We gather here with [F/A]open hearts');
    expect(transposed).toContain('[Verse 1]'); // section header preserved!
  });

  it('computes capo played keys and friendly guitar suggestions', () => {
    expect(getCapoPlayedKey('Bb', 3)).toBe('G');
    const suggestions = suggestCapoPositions('Bb');
    expect(suggestions.some((s) => s.capo === 3 && s.playedKey === 'G')).toBe(
      true,
    );
  });

  it('converts chords and parsed songs to Nashville Numbers', () => {
    expect(chordToNashville('G', 'G')).toBe('1');
    expect(chordToNashville('D/F#', 'G')).toBe('5/7');
    expect(chordToNashville('Em7', 'G')).toBe('6m7');
    expect(chordToNashville('C', 'G')).toBe('4');
    expect(chordToNashville('F', 'G')).toBe('b7');

    const nashville = songToNashville(parseChordPro(SAMPLE_SONG), 'G');
    const firstLyric = nashville.lines.find((l) => l.type === 'lyric');
    expect(firstLyric?.tokens?.[0]?.chord).toBe('1');
    expect(firstLyric?.tokens?.[1]?.chord).toBe('5/7');
  });

  it('extracts clean lyrics without chords or directives for Presentors', () => {
    const withHeaders = extractPlainLyrics(SAMPLE_SONG);
    expect(withHeaders).not.toContain('[');
    expect(withHeaders).not.toContain('{');
    expect(withHeaders).toContain('Verse 1');
    expect(withHeaders).toContain('We gather here with open hearts');
    expect(withHeaders).toContain('Chorus');

    const withoutHeaders = extractPlainLyrics(SAMPLE_SONG, {
      includeSectionHeaders: false,
    });
    expect(withoutHeaders).not.toContain('Verse 1');
    expect(withoutHeaders).toContain('Light the fire deep within us');
  });
});
