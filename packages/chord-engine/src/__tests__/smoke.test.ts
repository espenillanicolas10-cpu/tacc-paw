import { describe, expect, it } from 'vitest';
import { CHORD_ENGINE_VERSION } from '../index';

describe('@paw/chord-engine smoke', () => {
  it('exports package version', () => {
    expect(CHORD_ENGINE_VERSION).toBe('0.1.0');
  });
});
