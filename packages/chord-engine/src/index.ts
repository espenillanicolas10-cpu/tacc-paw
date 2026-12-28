export const CHORD_ENGINE_VERSION = '0.1.0';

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
