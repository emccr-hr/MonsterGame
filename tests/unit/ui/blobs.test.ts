import { describe, expect, it } from 'vitest';
import { outlines, spotRandom, type Pt } from '../../../src/ui/blobs';

/** Signed area: positive for outer edges (clockwise on screen), negative for holes. */
const area = (loop: Pt[]) => loop.reduce((sum, p, i) => sum + p.x * loop[(i + 1) % loop.length]!.y - loop[(i + 1) % loop.length]!.x * p.y, 0) / 2;
const of = (rows: string[]) => outlines((x, y) => rows[y]?.[x] === '#', 0, 0, rows[0]!.length, rows.length);

describe('outlines around tiles (Round 106)', () => {
  it('goes around one tile once', () => {
    const loops = of(['#']);
    expect(loops).toHaveLength(1);
    expect(loops[0]).toHaveLength(4);
    expect(area(loops[0]!)).toBe(1);
  });

  it('keeps a hole open', () => {
    expect(of(['###', '#.#', '###']).map(area).sort((a, b) => a - b)).toEqual([-1, 9]);
  });

  it('gives tiles touching at a corner their own outlines', () => {
    expect(of(['#.', '.#']).map(area)).toEqual([1, 1]);
    expect(of(['.#', '#.']).map(area)).toEqual([1, 1]);
  });

  it('covers exactly the tiles it was given, whatever the shape', () => {
    for (let salt = 0; salt < 20; salt++) {
      const inside = (x: number, y: number) => spotRandom(x, y, salt) < 0.5;
      let count = 0;
      for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) if (inside(x, y)) count++;
      expect(outlines(inside, 0, 0, 12, 12).reduce((sum, l) => sum + area(l), 0)).toBe(count);
    }
  });
});

describe('spotRandom', () => {
  it('is steady, between 0 and 1, and spread out', () => {
    const all = Array.from({ length: 1000 }, (_, i) => spotRandom(i % 40, Math.floor(i / 40), 6));
    expect(spotRandom(3, 4, 6)).toBe(spotRandom(3, 4, 6));
    expect(Math.min(...all)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...all)).toBeLessThan(1);
    expect(all.reduce((a, b) => a + b) / 1000).toBeCloseTo(0.5, 1);
  });
});
