import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkCopy, readCopies, writeCopy } from '../../../tools/saveFolder';

const save = (gems: number) => JSON.stringify({ version: 4, state: { gems } });
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute);
const id = 'abcd1234';

describe('copies in the saves folder (Round 108)', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'magic-saves-'));
  });
  afterEach(() => rmSync(dir, { recursive: true }));
  const files = (sub = '') => readdirSync(join(dir, sub)).filter((f) => f.endsWith('.json')).sort();

  it('keeps one newest file per game, and leaves other files alone', () => {
    writeFileSync(join(dir, 'anson-2026-12-14.json'), 'mine');
    writeCopy(dir, { id, name: 'Game 1', text: save(1) });
    writeCopy(dir, { id: 'zzzz9999', name: 'Game 1', text: save(7) });
    writeCopy(dir, { id, name: 'Game 1', text: save(2) });
    expect(files()).toEqual(['Game 1 (abcd1234).json', 'Game 1 (zzzz9999).json', 'anson-2026-12-14.json']);
    expect(readCopies(dir).map((c) => [c.id, c.name, c.text])).toEqual([[id, 'Game 1', save(2)], ['zzzz9999', 'Game 1', save(7)]]);
  });

  it('follows a new name', () => {
    writeCopy(dir, { id, name: 'Game 1', text: save(1) });
    writeCopy(dir, { id, name: 'Dragon', text: save(1) });
    expect(files()).toEqual(['Dragon (abcd1234).json']);
    writeCopy(dir, { id, name: 'dragon', text: save(1) });
    expect(files()).toEqual(['dragon (abcd1234).json']);
  });

  it('keeps an older copy at most once an hour, and the last 10', () => {
    writeCopy(dir, { id, name: 'Game 1', text: save(0) }, at(1, 8));
    writeCopy(dir, { id, name: 'Game 1', text: save(1) }, at(1, 9));
    writeCopy(dir, { id, name: 'Game 1', text: save(2) }, at(1, 9, 30));
    expect(files('older')).toEqual(['Game 1 (abcd1234) 2026-12-01 09.00.json']);
    expect(readFileSync(join(dir, 'older', files('older')[0]!), 'utf8')).toBe(save(0));
    for (let day = 2; day < 15; day++) writeCopy(dir, { id, name: 'Game 1', text: save(day + 10) }, at(day, 9));
    expect(files('older')).toHaveLength(10);
    expect(files('older').at(-1)).toContain('2026-12-14');
  });

  it('only takes real saves with plain names', () => {
    expect(checkCopy({ id, name: 'Game 1', text: save(1) })).toEqual({ id, name: 'Game 1', text: save(1) });
    for (const bad of [null, {}, { id: '../../evil', name: 'a', text: save(1) }, { id, name: '../evil', text: save(1) }, { id, name: 'a', text: 'hi' }, { id, name: 'a', text: '{}' }])
      expect(checkCopy(bad)).toBeNull();
  });
});
