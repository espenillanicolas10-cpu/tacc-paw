import { describe, expect, it } from 'vitest';
import {
  createSongMediaRequestSchema,
  createSongRequestSchema,
  MAX_CHORDPRO_LENGTH,
  musicalKeySchema,
  pdfUploadUrlRequestSchema,
  updateSongRequestSchema,
  validateChordProSyntax,
} from '../index';

describe('@paw/shared songs & media schemas', () => {
  it('validates BPM bounds, chordpro size, keys, and song metadata', () => {
    expect(
      createSongRequestSchema.safeParse({ title: 'Way Maker', bpm: 20 })
        .success,
    ).toBe(false);
    expect(
      createSongRequestSchema.safeParse({ title: 'Way Maker', bpm: 68 })
        .success,
    ).toBe(true);
    expect(
      createSongRequestSchema.safeParse({
        title: 'Huge Song',
        chordproContent: 'a'.repeat(MAX_CHORDPRO_LENGTH + 1),
      }).success,
    ).toBe(false);
    expect(updateSongRequestSchema.safeParse({}).success).toBe(false);

    expect(musicalKeySchema.safeParse('G').success).toBe(true);
    expect(musicalKeySchema.safeParse('F#m').success).toBe(true);
    expect(musicalKeySchema.safeParse('Bb').success).toBe(true);
    expect(musicalKeySchema.safeParse('H#').success).toBe(false);

    expect(validateChordProSyntax('[Verse 1]\n[G]Grace [D/F#]here').valid).toBe(
      true,
    );
    expect(validateChordProSyntax('[G Unclosed chord').valid).toBe(false);
    expect(validateChordProSyntax('{title: Missing brace').valid).toBe(false);
  });

  it('rejects non-https and mismatched provider media URLs', () => {
    expect(
      createSongMediaRequestSchema.safeParse({
        provider: 'youtube',
        label: 'Bad URL',
        url: 'javascript:alert(1)',
      }).success,
    ).toBe(false);
    expect(
      createSongMediaRequestSchema.safeParse({
        provider: 'youtube',
        label: 'Insecure URL',
        url: 'http://www.youtube.com/watch?v=aqz-KE-bpKQ',
      }).success,
    ).toBe(false);
    expect(
      createSongMediaRequestSchema.safeParse({
        provider: 'youtube',
        label: 'Wrong host',
        url: 'https://evil.example.com/watch?v=123',
      }).success,
    ).toBe(false);
    expect(
      createSongMediaRequestSchema.safeParse({
        provider: 'google_drive',
        category: 'dance_choreo',
        label: 'Choreo Drive',
        url: 'https://drive.google.com/file/d/abc',
      }).success,
    ).toBe(true);
  });

  it('enforces .pdf extension and 10MB max size', () => {
    expect(
      pdfUploadUrlRequestSchema.safeParse({
        filename: 'chart.png',
        sizeBytes: 1000,
      }).success,
    ).toBe(false);
    expect(
      pdfUploadUrlRequestSchema.safeParse({
        filename: 'chart.pdf',
        sizeBytes: 10_485_761,
      }).success,
    ).toBe(false);
    expect(
      pdfUploadUrlRequestSchema.safeParse({
        filename: 'flame-chart.pdf',
        sizeBytes: 250_000,
      }).success,
    ).toBe(true);
  });
});
