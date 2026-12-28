import { existsSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const currentDir = dirname(fileURLToPath(import.meta.url));
const migrationsDir = resolve(currentDir, '../../supabase/migrations');

describe('@paw/db migrations layout', () => {
  it('contains sequential NNNN_snake_case.sql migrations', () => {
    expect(existsSync(migrationsDir)).toBe(true);

    const files = readdirSync(migrationsDir)
      .filter((name) => name.endsWith('.sql'))
      .sort();

    expect(files.length).toBeGreaterThanOrEqual(1);

    const seenPrefixes = new Set<string>();
    for (const file of files) {
      expect(file).toMatch(/^\d{4}_[a-z0-9_]+\.sql$/);
      const prefix = file.slice(0, 4);
      expect(seenPrefixes.has(prefix)).toBe(false);
      seenPrefixes.add(prefix);
    }
  });
});
