import { describe, expect, it } from 'vitest';
import { BIOME_MAPS, HIDEOUT_SPOT } from '../../../src/data/maps';
import { HIDEOUTS, OUTBREAK, outbreakBanner, outbreakSpawn, outbreakSpecies, plural, rollOutbreak } from '../../../src/logic/outbreak';
import { createRng } from '../../../src/logic/rng';
import { realContent, scriptedRng } from '../helpers';

const content = realContent();

describe('outbreaks (Round 101)', () => {
  it('every biome but the Factory has its own hideout on the map, by a grass patch', () => {
    for (const m of BIOME_MAPS) {
      expect(!!m.hideout, m.id).toBe(m.id !== 'factory');
      if (!m.hideout) continue;
      expect(m.decor?.some((d) => d.sprite === `hideout-${m.id}`)).toBe(true);
      // The hideout blocks the tiles under it; its door opens onto grass.
      for (let y = HIDEOUT_SPOT.y; y < HIDEOUT_SPOT.y + HIDEOUT_SPOT.h; y++)
        for (let x = HIDEOUT_SPOT.x; x < HIDEOUT_SPOT.x + HIDEOUT_SPOT.w; x++) expect(m.rows[y]![x]).toBe('T');
      expect(m.rows[HIDEOUT_SPOT.door.y]![HIDEOUT_SPOT.door.x]).toBe(',');
    }
    expect(new Set(Object.values(HIDEOUTS)).size).toBe(Object.keys(HIDEOUTS).length);
  });

  it('only ordinary first forms of the biome have outbreaks (no dragons, cyborgs or evolved forms)', () => {
    const forest = outbreakSpecies(content, 'forest');
    expect(forest).toContain('bushtail');
    expect(forest).not.toContain('forest-dragon-egg');
    expect(forest.some((id) => id.startsWith('cyborg-'))).toBe(false);
    expect(outbreakSpecies(content, 'desert')).toContain('tombstone');
  });

  it('happens about 30% of the time, never in the Factory', () => {
    expect(rollOutbreak(content, 'factory', scriptedRng([], 0))).toBe(null);
    expect(rollOutbreak(content, 'forest', scriptedRng([], 0.999))).toBe(null);
    const rng = createRng(3);
    let hits = 0;
    for (let i = 0; i < 2000; i++) if (rollOutbreak(content, 'snowy', rng)) hits++;
    expect(hits / 2000).toBeGreaterThan(OUTBREAK.chance - 0.05);
    expect(hits / 2000).toBeLessThan(OUTBREAK.chance + 0.05);
  });

  it('every outbreak monster is the same kind', () => {
    const rng = createRng(9);
    for (let i = 0; i < 20; i++) expect(outbreakSpawn(content, 'yeti', [10], rng).species).toBe('yeti');
  });

  it('the banner says lots of them and where they hide', () => {
    expect(plural('Bushtail')).toBe('Bushtails');
    expect(plural('Tumbleball')).toBe('Tumbleballs');
    expect(plural('Dunestinger')).toBe('Dunestingers');
    expect(plural('Blizzard Boss')).toBe('Blizzard Bosses');
    expect(outbreakBanner(content, 'bushtail', 'forest')).toEqual({ title: 'OUTBREAK! LOTS OF BUSHTAILS!', where: "They're hiding in the Hollow Log!" });
  });
});
