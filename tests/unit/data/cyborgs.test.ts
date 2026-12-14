// Cyborgs (Round 92): a cyborg of every monster in the Factory, its weakest move swapped for Metal Claw.
import { describe, expect, it } from 'vitest';
import { cyborgId, swapWeakest, withCyborgs } from '../../../src/data/cyborgs';
import { gateMonsters } from '../../../src/data/validate';
import { startingBiomes } from '../../../src/logic/game';
import { canSwim } from '../../../src/logic/riding';
import { MIXED_POOL, spawnTable, tubeTable } from '../../../src/logic/spawning';
import { realContent } from '../helpers';

const content = realContent();
const originals = content.monsters.filter((m) => m.kind === 'monster' && !m.cyborgOf);
const cyborgs = content.monsters.filter((m) => m.cyborgOf);
const byId = (id: string) => content.monsters.find((m) => m.id === id)!;
const power = (move: string) => content.rules.powerTiers[content.moves.find((m) => m.id === move)!.power];

describe('swapWeakest', () => {
  const tiers: Record<string, number> = { a: 50, b: 30, c: 65, d: 30, sleep: 0, heal: 0 };
  const p = (m: string) => tiers[m] ?? 0;

  it('swaps the weakest attack; on a tie, the later one', () => {
    expect(swapWeakest(['a', 'b', 'c'], 'claw', p)).toEqual(['a', 'claw', 'c']);
    expect(swapWeakest(['a', 'b', 'c', 'd'], 'claw', p)).toEqual(['a', 'b', 'c', 'claw']);
  });

  it('keeps moves that are not attacks (no power), and adds the claw when there is no attack', () => {
    expect(swapWeakest(['a', 'sleep', 'c', 'heal'], 'claw', p)).toEqual(['claw', 'sleep', 'c', 'heal']);
    expect(swapWeakest(['heal'], 'claw', p)).toEqual(['heal', 'claw']);
  });

  it('keeps every move when it already knows the new one', () => {
    expect(swapWeakest(['a', 'claw'], 'claw', p)).toEqual(['a', 'claw']);
  });
});

describe('cyborgs in the real data', () => {
  it('makes one cyborg of every monster (not Avatar), living in the Factory', () => {
    expect(cyborgs).toHaveLength(originals.length);
    for (const m of originals) {
      const c = byId(cyborgId(m.id));
      expect(c, m.id).toMatchObject({ name: `Cyborg ${m.name}`, biome: 'factory', cyborgOf: m.id, ability: m.ability, scale: m.scale, spawnWeight: m.spawnWeight, baseStats: m.baseStats });
    }
    expect(content.monsters.some((m) => m.kind === 'boss' && m.cyborgOf)).toBe(false);
  });

  it('keeps the same attacks except the weakest, which becomes Metal Claw', () => {
    for (const c of cyborgs) {
      const m = byId(c.cyborgOf!);
      expect(c.moves, c.id).toContain('metal-claw');
      const attacks = m.moves.map(power).filter((x) => x > 0);
      const gone = m.moves.filter((mv) => !c.moves.includes(mv));
      if (attacks.length === 0) {
        expect(c.moves, c.id).toEqual([...m.moves, 'metal-claw']);
        continue;
      }
      expect(c.moves.length).toBe(m.moves.length);
      expect(gone, c.id).toHaveLength(1);
      expect(power(gone[0]!), c.id).toBe(Math.min(...attacks));
    }
  });

  it('cyborgs evolve into cyborgs at the same level', () => {
    const queen = byId(cyborgId('anti-ant'));
    expect(queen.evolvesTo?.monster.startsWith('cyborg-')).toBe(true);
    for (const c of cyborgs) {
      const m = byId(c.cyborgOf!);
      expect(c.evolvesTo, c.id).toEqual(m.evolvesTo ? { ...m.evolvesTo, monster: cyborgId(m.evolvesTo.monster) } : null);
      expect(c.evolvesFrom, c.id).toBe(m.evolvesFrom ? cyborgId(m.evolvesFrom) : null);
    }
  });

  it("aren't needed for the Avatar gate (Round 92) and never appear on their own (Round 100)", () => {
    expect(gateMonsters(content)).toHaveLength(35);
    expect(spawnTable(content, MIXED_POOL).filter((e) => e.item.startsWith('cyborg-'))).toHaveLength(0);
    for (const b of content.biomes) expect(spawnTable(content, b.id).filter((e) => e.item.startsWith('cyborg-')), b.id).toHaveLength(0);
  });

  it('drop out of the tubes (Round 100) with their original weights', () => {
    const table = tubeTable(content);
    const firsts = originals.filter((m) => m.spawnWeight !== null && m.biome !== 'factory');
    expect(table.filter((e) => e.item.startsWith('cyborg-'))).toHaveLength(firsts.length + 1); // + the cyborg Metal Dragon Egg
    for (const m of firsts) expect(table.find((e) => e.item === cyborgId(m.id))?.weight, m.id).toBe(m.spawnWeight);
  });

  it("can't be the first biome; a Big cyborg Beach monster still swims", () => {
    expect(startingBiomes(content).map((b) => b.id)).not.toContain('factory');
    const beach = originals.find((m) => m.biome === 'beach')!;
    expect(canSwim(content, { big: true, species: cyborgId(beach.id) })).toBe(true);
  });

  it('adds nothing when no biome makes cyborgs', () => {
    const plain = { ...content, monsters: originals, biomes: content.biomes.filter((b) => !b.cyborgs) };
    expect(withCyborgs(plain).monsters).toHaveLength(originals.length);
  });
});
