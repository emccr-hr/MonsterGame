import { describe, expect, it } from 'vitest';
import { saveFileName } from '../../../src/state/saveFile';

describe('save file backup', () => {
  it('names the file with the date', () => {
    expect(saveFileName(new Date(2026, 10, 22))).toBe('magic-and-monsters-save-2026-11-22.json');
  });
});
