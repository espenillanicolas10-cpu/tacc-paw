import { isChordToken } from './transpose';

export type MusicalKey =
  | 'C'
  | 'C#'
  | 'Db'
  | 'D'
  | 'D#'
  | 'Eb'
  | 'E'
  | 'F'
  | 'F#'
  | 'Gb'
  | 'G'
  | 'G#'
  | 'Ab'
  | 'A'
  | 'A#'
  | 'Bb'
  | 'B';

export interface ChordToken {
  chord?: string;
  lyric: string;
}

export interface ChordProLine {
  type: 'section' | 'lyric' | 'directive' | 'blank';
  raw: string;
  sectionLabel?: string;
  tokens?: ChordToken[];
}

export interface ParsedChordProSong {
  title?: string;
  artist?: string;
  key?: MusicalKey;
  bpm?: number;
  lines: ChordProLine[];
}

function parseLyricTokens(raw: string): ChordToken[] {
  const tokens: ChordToken[] = [];
  const regex = /\[([^\]]+)\]/g;
  let lastIndex = 0;
  let pendingChord: string | undefined;

  let match: RegExpExecArray | null = regex.exec(raw);
  while (match !== null) {
    const textBefore = raw.slice(lastIndex, match.index);
    if (textBefore.length > 0 || pendingChord) {
      tokens.push({
        ...(pendingChord ? { chord: pendingChord } : {}),
        lyric: textBefore,
      });
      pendingChord = undefined;
    }

    const inner = (match[1] ?? '').trim();
    if (isChordToken(inner)) {
      pendingChord = inner;
    }
    lastIndex = match.index + match[0].length;
    match = regex.exec(raw);
  }

  const trailing = raw.slice(lastIndex);
  if (trailing.length > 0 || pendingChord) {
    tokens.push({
      ...(pendingChord ? { chord: pendingChord } : {}),
      lyric: trailing,
    });
  }

  return tokens;
}

export function parseChordPro(content: string): ParsedChordProSong {
  const song: ParsedChordProSong = { lines: [] };
  const rawLines = content.split(/\r?\n/);

  for (const raw of rawLines) {
    const trimmed = raw.trim();
    if (!trimmed) {
      song.lines.push({ type: 'blank', raw });
      continue;
    }

    // Directives {key: value} or {soc}
    const directiveMatch = /^\{([a-zA-Z_]+)(?:\s*:\s*(.*?))?\}$/.exec(trimmed);
    if (directiveMatch) {
      const directive = (directiveMatch[1] ?? '').toLowerCase();
      const value = (directiveMatch[2] ?? '').trim();

      if (directive === 'title' || directive === 't') {
        song.title = value;
      } else if (directive === 'artist' || directive === 'subtitle' || directive === 'st') {
        song.artist = value;
      } else if (directive === 'key') {
        song.key = value as MusicalKey;
      } else if (directive === 'bpm' || directive === 'tempo') {
        const parsedBpm = Number.parseInt(value, 10);
        if (!Number.isNaN(parsedBpm)) song.bpm = parsedBpm;
      } else if (directive === 'soc' || directive === 'start_of_chorus') {
        song.lines.push({
          type: 'section',
          raw,
          sectionLabel: value || 'Chorus',
        });
        continue;
      } else if (directive === 'comment' || directive === 'c') {
        song.lines.push({
          type: 'section',
          raw,
          sectionLabel: value,
        });
        continue;
      }

      song.lines.push({ type: 'directive', raw });
      continue;
    }

    // Standalone section header like [Verse 1], [Chorus], [Bridge]
    const sectionMatch = /^\[([^\]]+)\]$/.exec(trimmed);
    if (sectionMatch && !isChordToken(sectionMatch[1] ?? '')) {
      song.lines.push({
        type: 'section',
        raw,
        sectionLabel: (sectionMatch[1] ?? '').trim(),
      });
      continue;
    }

    song.lines.push({
      type: 'lyric',
      raw,
      tokens: parseLyricTokens(raw),
    });
  }

  return song;
}
