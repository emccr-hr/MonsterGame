import { describe, expect, it } from 'vitest';
import { BIOME_MAPS } from '../../../src/data/maps';
import { activeOf, resolveTurn, startBattle, type BattleEvent } from '../../../src/logic/battle';
import { newGame, type GameState } from '../../../src/logic/game';
import { becomeMaster, hasSchool, masterBoost, schoolText } from '../../../src/logic/school';
import { mon, realContent, scriptedRng } from '../helpers';

const content = realContent();

function rich(gems = 150): GameState {
  return { ...newGame(content, 'forest', 1), gems };
}

describe('schools and biome masters (Round 98)', () => {
  it('every biome has a school except the Factory', () => {
    for (const b of content.biomes) expect(hasSchool(content, b.id)).toBe(b.id !== 'factory');
    expect(hasSchool(content, 'nowhere')).toBe(false);
  });

  it('every biome town has a school building on its map, except Gear Town', () => {
    for (const m of BIOME_MAPS) {
      const schools = m.rows.join('').split('S').length - 1;
      expect(schools, m.id).toBe(hasSchool(content, m.id) ? 1 : 0);
    }
  });

  it('paying 100 gems makes you the master of that biome', () => {
    const r = becomeMaster(content, rich(), 'snowy');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.gems).toBe(50);
    expect(r.state.masters).toEqual(['snowy']);
  });

  it('says no without enough gems, a second time, or in the Factory', () => {
    const poor = becomeMaster(content, rich(99), 'snowy');
    expect(poor.ok).toBe(false);
    if (!poor.ok) expect(poor.reason).toMatch(/need 100 Magic Gems .* You have 99/);
    const once = becomeMaster(content, rich(), 'snowy');
    if (!once.ok) throw new Error(once.reason);
    const twice = becomeMaster(content, once.state, 'snowy');
    expect(twice.ok).toBe(false);
    if (!twice.ok) expect(twice.reason).toMatch(/already the Snowy Master/);
    expect(becomeMaster(content, rich(), 'factory').ok).toBe(false);
  });

  it('only monsters from your biomes get the 20% boost', () => {
    expect(masterBoost(content, ['snowy'], 'yeti')).toBeCloseTo(1.2);
    expect(masterBoost(content, ['snowy'], 'peggy')).toBe(1);
    expect(masterBoost(content, [], 'yeti')).toBe(1);
  });

  it('the school sign offers the deal, then congratulates the master', () => {
    expect(schoolText(content, rich(), 'snowy')).toMatch(/pay 100 Magic Gems .* Press Space to pay\.$/);
    expect(schoolText(content, { ...rich(), masters: ['snowy'] }, 'snowy')).toMatch(/you are the Snowy Master!/);
  });

  it('a master’s monster hits about 20% harder in battle', () => {
    const hit = (masters: string[]) => {
      const s = startBattle('wild', [mon(content, 'yeti', 30, { moves: ['hit'] })], mon(content, 'dumble', 30, { moves: ['hit'] }), {}, masters);
      const { events } = resolveTurn(content, s, { kind: 'move', move: 'hit' }, scriptedRng([], 0.999));
      const e = events.find((x): x is Extract<BattleEvent, { type: 'damage' }> => x.type === 'damage' && x.side === 'enemy');
      expect(activeOf(s.enemy)).not.toBeNull();
      return e!.amount;
    };
    const plain = hit([]);
    const master = hit(['snowy']);
    expect(master).toBeGreaterThan(plain);
    expect(master / plain).toBeCloseTo(1.2, 1);
  });
});
