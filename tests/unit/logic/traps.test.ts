import { describe, expect, it } from 'vitest';
import { newGame, type GameState } from '../../../src/logic/game';
import { createRng } from '../../../src/logic/rng';
import { shopRows } from '../../../src/logic/shop';
import { baitsInBag, collectTrap, setTrap, timeLeftWords, trapBigChance, trapStatus, trapWaitMs } from '../../../src/logic/traps';
import { realContent, scriptedRng } from '../helpers';

const content = realContent();
const T0 = 1_000_000;

function stocked(bag: Record<string, number> = { trap: 3, berry: 2, cockroach: 1, steak: 1, buffet: 1 }): GameState {
  return { ...newGame(content, 'forest', 1), bag: { cage: 10, ...bag } };
}

describe('the trading post (Round 102)', () => {
  it('sells the trap and the four baits at the designer\'s prices; the shop does not', () => {
    const trading = shopRows(content, stocked(), 'trading').map((r) => [r.id, r.price]);
    expect(trading).toEqual([['trap', 10], ['berry', 1], ['cockroach', 5], ['steak', 20], ['buffet', 50]]);
    const shop = shopRows(content, stocked()).map((r) => r.id);
    expect(shop).toContain('cage');
    expect(shop).not.toContain('trap');
    expect(shop).not.toContain('berry');
  });

  it('bait tiers: Big chance and how quick', () => {
    const base = content.rules.big.chance;
    expect(trapBigChance(content, 'berry')).toBeCloseTo(base);
    expect(trapBigChance(content, 'cockroach')).toBeCloseTo(base + 0.05);
    expect(trapBigChance(content, 'steak')).toBeCloseTo(base + 0.2);
    expect(trapBigChance(content, 'buffet')).toBeCloseTo(base + 0.5);
    const berry = trapWaitMs(content, 'berry');
    expect(trapWaitMs(content, 'cockroach')).toBe(berry);
    expect(trapWaitMs(content, 'steak')).toBe(Math.round(berry * 0.7));
    expect(trapWaitMs(content, 'buffet')).toBe(Math.round(berry * 0.5));
  });
});

describe('traps (Round 102)', () => {
  it('setting a trap uses one trap and one bait, on grass only', () => {
    expect(setTrap(content, stocked(), 'forest', 5, 5, 'berry', false, T0).ok).toBe(false);
    const r = setTrap(content, stocked(), 'forest', 5, 5, 'steak', true, T0);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.bag.trap).toBe(2);
    expect(r.state.bag.steak).toBe(0);
    expect(r.state.traps).toEqual([{ id: 1, area: 'forest', x: 5, y: 5, bait: 'steak', readyAt: T0 + trapWaitMs(content, 'steak') }]);
    expect(baitsInBag(content, r.state).map((b) => b.item.id)).toEqual(['berry', 'cockroach', 'buffet']);
  });

  it('says no without a trap or bait, on a tile with a trap, or past 3 traps', () => {
    expect(setTrap(content, stocked({ berry: 1 }), 'forest', 1, 1, 'berry', true, T0).ok).toBe(false);
    expect(setTrap(content, stocked({ trap: 1 }), 'forest', 1, 1, 'berry', true, T0).ok).toBe(false);
    let s = stocked({ trap: 9, berry: 9 });
    for (const x of [1, 2, 3]) {
      const r = setTrap(content, s, 'forest', x, 1, 'berry', true, T0);
      if (!r.ok) throw new Error(r.reason);
      s = r.state;
    }
    expect(setTrap(content, s, 'forest', 1, 1, 'berry', true, T0).ok).toBe(false);
    const fourth = setTrap(content, s, 'forest', 9, 9, 'berry', true, T0);
    expect(fourth.ok).toBe(false);
    if (!fourth.ok) expect(fourth.reason).toMatch(/only set 3 traps/);
  });

  it('a ready trap gives you a monster from that place; not before', () => {
    const set = setTrap(content, stocked(), 'forest', 5, 5, 'berry', true, T0);
    if (!set.ok) throw new Error(set.reason);
    const trap = set.state.traps[0]!;
    expect(trapStatus(trap, T0).ready).toBe(false);
    const early = collectTrap(content, set.state, trap.id, 'forest', T0 + 1000, createRng(1));
    expect(early.ok).toBe(false);
    if (!early.ok) expect(early.reason).toMatch(/Come back in about 3 minutes/);
    const later = collectTrap(content, set.state, trap.id, 'forest', trap.readyAt, createRng(1));
    expect(later.ok).toBe(true);
    if (!later.ok) return;
    expect(later.state.traps).toEqual([]);
    expect(later.state.team.length + later.state.backpack.length).toBe(1);
    expect(content.monsters.find((m) => m.id === later.monster)!.biome).toBe('forest');
    expect(later.monster!.startsWith('cyborg-')).toBe(false);
  });

  it('Buffet bait makes a Big one likely', () => {
    const set = setTrap(content, stocked(), 'forest', 5, 5, 'buffet', true, T0);
    if (!set.ok) throw new Error(set.reason);
    const t = set.state.traps[0]!;
    // Dice just under the Big chance (0.51) → Big; just over → not.
    const lucky = collectTrap(content, set.state, t.id, 'forest', t.readyAt, scriptedRng([0, 0.5, 0.5], 0.5));
    expect(lucky.ok && lucky.big).toBe(true);
  });

  it('time left in kid words', () => {
    expect(timeLeftWords(30_000)).toBe('less than a minute');
    expect(timeLeftWords(61_000)).toBe('about 2 minutes');
    expect(timeLeftWords(60_000)).toBe('about 1 minute');
  });
});
