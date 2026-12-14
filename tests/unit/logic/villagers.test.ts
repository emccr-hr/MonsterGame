import { describe, expect, it } from 'vitest';
import { BIOME_MAPS } from '../../../src/data/maps';
import { VILLAGERS, villagerRoute, villagerStops } from '../../../src/logic/villagers';
import { isWalkable, kindAt } from '../../../src/world/grid';

describe('villagers (Round 102)', () => {
  it('logs, posts, water and a nerf gun walk around (Rounds 102 and 104)', () => {
    expect(VILLAGERS.kinds).toEqual(['villager-logs', 'villager-posts', 'villager-water', 'villager-nerf']);
  });

  it('every village has stops on both lanes, never on a building, grass or wall', () => {
    for (const map of BIOME_MAPS) {
      const open = (x: number, y: number) => isWalkable(kindAt(map, { x, y })) && kindAt(map, { x, y }) !== 'encounter';
      const stops = villagerStops(map.rows[0]!.length, open);
      expect(new Set(stops.map((s) => s.y)), map.id).toEqual(new Set([3, 5]));
      for (const s of stops) {
        expect(open(s.x, s.y)).toBe(true);
        expect(open(s.x, VILLAGERS.crossRow), `${map.id} cross at ${s.x}`).toBe(true);
      }
      // Every route only walks on open tiles.
      for (const a of stops.slice(0, 6)) for (const b of stops.slice(-6)) {
        const pts = villagerRoute(a, b);
        for (let i = 1; i < pts.length; i++) {
          const [p, q] = [pts[i - 1]!, pts[i]!];
          for (let x = Math.min(p.x, q.x); x <= Math.max(p.x, q.x); x++) for (let y = Math.min(p.y, q.y); y <= Math.max(p.y, q.y); y++) expect(open(x, y), `${map.id} ${x},${y}`).toBe(true);
        }
      }
    }
  });

  it('walks along the lane first, then across', () => {
    expect(villagerRoute({ x: 2, y: 3 }, { x: 9, y: 5 })).toEqual([{ x: 2, y: 3 }, { x: 9, y: 3 }, { x: 9, y: 5 }]);
    expect(villagerRoute({ x: 2, y: 3 }, { x: 9, y: 3 })).toEqual([{ x: 2, y: 3 }, { x: 9, y: 3 }]);
  });
});
