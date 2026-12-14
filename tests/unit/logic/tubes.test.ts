import { describe, expect, it } from 'vitest';
import { ANSONVILLE, mapById } from '../../../src/data/maps';
import { createRng } from '../../../src/logic/rng';
import { hasNaturalSpawns, rollTubeSpawn, tubeTable } from '../../../src/logic/spawning';
import { grassPatches, tubesOverPatches } from '../../../src/logic/tubes';
import { realContent } from '../helpers';

const content = realContent();

describe('cyborg tubes (Round 100)', () => {
  for (const map of [ANSONVILLE, mapById('factory')]) {
    it(`${map.id}: a tube for every grass patch, each dropping into its own patch`, () => {
      const patches = grassPatches(map.rows);
      const tubes = map.tubes ?? [];
      expect(tubes).toHaveLength(patches.length);
      for (const p of patches) {
        const mine = tubes.filter((t) => p.some((g) => g.x === t.drop.x && g.y === t.drop.y));
        expect(mine, JSON.stringify(p[0])).toHaveLength(1);
      }
      for (const t of tubes) {
        expect(map.rows[t.drop.y]![t.drop.x]).toBe(',');
        // The nozzle hangs right above the drop tile.
        const end = t.path[t.path.length - 1]!;
        expect(end.x).toBeCloseTo(t.drop.x + 0.5);
        expect(end.y).toBeLessThan(t.drop.y + 0.5);
        expect(end.y).toBeGreaterThan(t.drop.y - 1);
      }
    });
  }

  it('Ansonville has six patches; its tubes all start at the machine by the Factory gate', () => {
    expect(grassPatches(ANSONVILLE.rows)).toHaveLength(6);
    for (const t of ANSONVILLE.tubes!) expect(Math.abs(t.path[0]!.x - ANSONVILLE.tubeHub!.x)).toBeLessThan(1);
  });

  it('only cyborgs and the Metal Dragon Egg drop out; nothing appears on its own in the Factory', () => {
    const ids = tubeTable(content).map((e) => e.item);
    expect(ids.every((id) => id.startsWith('cyborg-') || id === 'metal-dragon-egg')).toBe(true);
    expect(ids).toContain('cyborg-tombstone');
    expect(hasNaturalSpawns(content, 'factory')).toBe(false);
    expect(hasNaturalSpawns(content, 'forest')).toBe(true);
    expect(hasNaturalSpawns(content, 'ansonville')).toBe(true);
    const rng = createRng(7);
    for (let i = 0; i < 50; i++) expect(ids).toContain(rollTubeSpawn(content, [10], rng).species);
  });

  it('a patch tube hangs over the top middle of its patch', () => {
    const rows = ['#####', '#.,,#', '#.,,#', '#####'];
    const [tube] = tubesOverPatches(rows);
    const round = (n: number) => Math.round(n * 100) / 100;
    expect(tube!.drop).toEqual({ x: 2, y: 1 });
    expect(tube!.path.map((p) => [round(p.x), round(p.y)])).toEqual([[1.4, -0.4], [2.5, -0.4], [2.5, 0.75]]);
  });
});
