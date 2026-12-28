import { describe, expect, it } from 'vitest';
import {
  createSongMediaRequestSchema,
  createSongRequestSchema,
  pdfUploadUrlRequestSchema,
  updateSongRequestSchema,
} from '../index';

describe('@paw/shared songs & media schemas', () => {
  it('validates BPM bounds and song metadata', () => {
    expect(
      createSongRequestSchema.safeParse({ title: 'Way Maker', bpm: 20 })
        .success,
    ).toBe(false);
    expect(
      createSongRequestSchema.safeParse({ title: 'Way Maker', bpm: 68 })
        .success,
    ).toBe(true);
    expect(updateSongRequestSchema.safeParse({}).success).toBe(false);
  });

  it('rejects non-http(s) media URLs', () => {
    expect(
      createSongMediaRequestSchema.safeParse({
        provider: 'youtube',
        label: 'Bad URL',
        url: 'javascript:alert(1)',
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
