import { parseChordPro } from './parser';

export function extractPlainLyrics(
  content: string,
  options?: { includeSectionHeaders?: boolean },
): string {
  const includeHeaders = options?.includeSectionHeaders ?? true;
  const parsed = parseChordPro(content);
  const output: string[] = [];

  for (const line of parsed.lines) {
    if (line.type === 'directive') continue;

    if (line.type === 'blank') {
      if (output.length > 0 && output[output.length - 1] !== '') {
        output.push('');
      }
      continue;
    }

    if (line.type === 'section') {
      if (includeHeaders && line.sectionLabel) {
        if (output.length > 0 && output[output.length - 1] !== '') {
          output.push('');
        }
        output.push(line.sectionLabel);
      }
      continue;
    }

    const lyricText = (line.tokens ?? [])
      .map((token) => token.lyric)
      .join('')
      .replace(/[ \t]+/g, ' ')
      .trimEnd();

    if (lyricText.trim().length > 0) {
      output.push(lyricText);
    }
  }

  while (output[output.length - 1] === '') {
    output.pop();
  }

  return output.join('\n');
}
