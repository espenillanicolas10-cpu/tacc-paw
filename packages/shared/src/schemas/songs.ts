import { z } from 'zod';
import { apiSuccessSchema } from '../api-envelope';
import {
  mediaCategorySchema,
  mediaProviderSchema,
  type MediaProvider,
} from '../enums';
import { isSafePushEndpointUrl } from './url';

export const musicalKeySchema = z
  .string()
  .trim()
  .regex(/^[A-G](#|b)?m?$/, 'Invalid musical key.');

export const songLyricsQuerySchema = z.object({
  key: musicalKeySchema.optional(),
  includeSectionHeaders: z.boolean().default(true),
});
export type SongLyricsQuery = z.infer<typeof songLyricsQuerySchema>;

export const MAX_CHORDPRO_LENGTH = 100_000;

export function validateChordProSyntax(content: string): {
  valid: boolean;
  line?: number;
  message?: string;
} {
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    let inBracket = false;
    let inBrace = false;

    for (let c = 0; c < line.length; c += 1) {
      const ch = line[c];
      if (ch === '[') {
        if (inBracket) {
          return {
            valid: false,
            line: i + 1,
            message: `Nested "[" bracket on line ${i + 1}.`,
          };
        }
        inBracket = true;
      } else if (ch === ']') {
        if (!inBracket) {
          return {
            valid: false,
            line: i + 1,
            message: `Unmatched "]" bracket on line ${i + 1}.`,
          };
        }
        inBracket = false;
      } else if (ch === '{') {
        if (inBrace) {
          return {
            valid: false,
            line: i + 1,
            message: `Nested "{" directive on line ${i + 1}.`,
          };
        }
        inBrace = true;
      } else if (ch === '}') {
        if (!inBrace) {
          return {
            valid: false,
            line: i + 1,
            message: `Unmatched "}" directive on line ${i + 1}.`,
          };
        }
        inBrace = false;
      }
    }

    if (inBracket) {
      return {
        valid: false,
        line: i + 1,
        message: `Unclosed "[" bracket on line ${i + 1}.`,
      };
    }
    if (inBrace) {
      return {
        valid: false,
        line: i + 1,
        message: `Unclosed "{" directive on line ${i + 1}.`,
      };
    }
  }

  return { valid: true };
}

export function isValidMediaUrlForProvider(
  provider: MediaProvider,
  rawUrl: string,
): boolean {
  if (!isSafePushEndpointUrl(rawUrl)) {
    return false;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  const host = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  switch (provider) {
    case 'youtube':
      return /(^|\.)(youtube\.com|youtu\.be)$/.test(host);
    case 'spotify':
      return /(^|\.)spotify\.com$/.test(host);
    case 'google_drive':
      return /^(drive|docs)\.google\.com$/.test(host);
    case 'pdf_upload':
    case 'other':
      return true;
    default:
      return false;
  }
}

export const songMediaLinkSchema = z.object({
  id: z.string().uuid(),
  songId: z.string().uuid(),
  provider: mediaProviderSchema,
  category: mediaCategorySchema,
  label: z.string().min(1),
  url: z.string().url(),
  notes: z.string().nullable(),
  sortOrder: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
});
export type SongMediaLink = z.infer<typeof songMediaLinkSchema>;

export const songSummarySchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1),
  artist: z.string().nullable(),
  defaultKey: z.string().min(1).max(6),
  bpm: z.number().int().min(30).max(260).nullable(),
  timeSignature: z.string().min(1),
  ccliNumber: z.string().nullable(),
  tags: z.array(z.string()),
  hasPdf: z.boolean(),
  mediaCount: z.number().int().nonnegative(),
  updatedAt: z.string().datetime(),
});
export type SongSummary = z.infer<typeof songSummarySchema>;

export const songDetailSchema = songSummarySchema.extend({
  chordproContent: z.string(),
  pdfStoragePath: z.string().nullable(),
  notes: z.string().nullable(),
  mediaLinks: z.array(songMediaLinkSchema),
  createdAt: z.string().datetime(),
});
export type SongDetail = z.infer<typeof songDetailSchema>;

export const songsQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  tag: z.string().trim().max(48).optional(),
  key: z.string().trim().max(6).optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(50),
});
export type SongsQuery = z.infer<typeof songsQuerySchema>;

export const songsListDataSchema = z.object({
  items: z.array(songSummarySchema),
  total: z.number().int().nonnegative(),
  availableTags: z.array(z.string()),
});
export type SongsListData = z.infer<typeof songsListDataSchema>;

export const createSongRequestSchema = z.object({
  title: z.string().trim().min(2).max(120),
  artist: z.string().trim().max(120).nullable().optional(),
  defaultKey: z.string().trim().min(1).max(6).default('C'),
  bpm: z.number().int().min(30).max(260).nullable().optional(),
  timeSignature: z.string().trim().min(3).max(8).default('4/4'),
  ccliNumber: z.string().trim().max(32).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(12).default([]),
  chordproContent: z.string().max(MAX_CHORDPRO_LENGTH).default(''),
  notes: z.string().trim().max(600).nullable().optional(),
});
export type CreateSongRequest = z.infer<typeof createSongRequestSchema>;

export const updateSongRequestSchema = z
  .object({
    title: z.string().trim().min(2).max(120).optional(),
    artist: z.string().trim().max(120).nullable().optional(),
    defaultKey: z.string().trim().min(1).max(6).optional(),
    bpm: z.number().int().min(30).max(260).nullable().optional(),
    timeSignature: z.string().trim().min(3).max(8).optional(),
    ccliNumber: z.string().trim().max(32).nullable().optional(),
    tags: z.array(z.string().trim().min(1).max(32)).max(12).optional(),
    chordproContent: z.string().max(MAX_CHORDPRO_LENGTH).optional(),
    notes: z.string().trim().max(600).nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one song field must be provided.',
  });
export type UpdateSongRequest = z.infer<typeof updateSongRequestSchema>;

export const createSongMediaRequestSchema = z
  .object({
    provider: mediaProviderSchema,
    category: mediaCategorySchema.default('rehearsal_audio'),
    label: z.string().trim().min(2).max(100),
    url: z
      .string()
      .trim()
      .url()
      .refine((value) => /^https:\/\//i.test(value), {
        message: 'Media URL must start with https://.',
      }),
    notes: z.string().trim().max(240).nullable().optional(),
  })
  .refine((value) => isValidMediaUrlForProvider(value.provider, value.url), {
    message: 'Media URL does not match a valid host for the selected provider.',
    path: ['url'],
  });
export type CreateSongMediaRequest = z.infer<
  typeof createSongMediaRequestSchema
>;

export const songLyricsDataSchema = z.object({
  songId: z.string().uuid(),
  title: z.string().min(1),
  key: z.string().min(1),
  plainLyrics: z.string(),
});
export type SongLyricsData = z.infer<typeof songLyricsDataSchema>;

export const pdfUploadUrlRequestSchema = z.object({
  filename: z
    .string()
    .trim()
    .min(5)
    .max(120)
    .refine((name) => name.toLowerCase().endsWith('.pdf'), {
      message: 'Only .pdf chord sheets are supported.',
    }),
  sizeBytes: z.number().int().min(1).max(10_485_760),
});
export type PdfUploadUrlRequest = z.infer<typeof pdfUploadUrlRequestSchema>;

export const pdfUploadUrlDataSchema = z.object({
  uploadUrl: z.string().min(1),
  storagePath: z.string().min(1),
  expiresIn: z.number().int().positive(),
});
export type PdfUploadUrlData = z.infer<typeof pdfUploadUrlDataSchema>;

export const pdfDownloadUrlDataSchema = z.object({
  downloadUrl: z.string().min(1),
  storagePath: z.string().min(1),
  expiresIn: z.number().int().positive(),
});
export type PdfDownloadUrlData = z.infer<typeof pdfDownloadUrlDataSchema>;

export const songsListResponseSchema = apiSuccessSchema(songsListDataSchema);
export const songDetailResponseSchema = apiSuccessSchema(songDetailSchema);
export const songLyricsResponseSchema = apiSuccessSchema(songLyricsDataSchema);
export const songMediaResponseSchema = apiSuccessSchema(songMediaLinkSchema);
export const pdfUploadUrlResponseSchema = apiSuccessSchema(
  pdfUploadUrlDataSchema,
);
export const pdfDownloadUrlResponseSchema = apiSuccessSchema(
  pdfDownloadUrlDataSchema,
);
