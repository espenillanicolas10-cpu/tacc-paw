import { describe, expect, it } from 'vitest';
import { sanitizePdfFilename, stripBucketPrefix } from './songs';

describe('supabase songs helpers', () => {
  it('sanitizes PDF filenames and rejects traversal or non-PDF inputs', () => {
    expect(sanitizePdfFilename('Flame Lead Sheet.pdf')).toBe(
      'Flame-Lead-Sheet.pdf',
    );
    expect(sanitizePdfFilename('folder/sub/chart_v2.PDF')).toBe('chart_v2.PDF');
    expect(() => sanitizePdfFilename('../secret.pdf')).not.toThrow();
    expect(sanitizePdfFilename('../secret.pdf')).toBe('secret.pdf');
    expect(() => sanitizePdfFilename('evil..name.pdf')).toThrow();
    expect(() => sanitizePdfFilename('notes.txt')).toThrow();
    expect(() => sanitizePdfFilename('.pdf')).toThrow();
  });

  it('strips bucket prefix cleanly for Supabase Storage calls', () => {
    expect(
      stripBucketPrefix('chord-pdfs/song-1/lead.pdf', 'chord-pdfs'),
    ).toBe('song-1/lead.pdf');
    expect(
      stripBucketPrefix('/chord-pdfs/song-1/lead.pdf', 'chord-pdfs'),
    ).toBe('song-1/lead.pdf');
    expect(stripBucketPrefix('song-1/lead.pdf', 'chord-pdfs')).toBe(
      'song-1/lead.pdf',
    );
  });
});
