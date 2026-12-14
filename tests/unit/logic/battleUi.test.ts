import { describe, expect, it } from 'vitest';
import { resolveTurn, startBattle } from '../../../src/logic/battle';
import { bagMenu, battleSpriteSize, eventText, mainMenu, moveMenu, sideName, targetMenu, teamMenu } from '../../../src/logic/battleUi';
import { mon, realContent, scriptedRng } from '../helpers';

const content = realContent();
const bag = { cage: 5, potion: 1, 'wake-up-snack': 1 };

describe('battle menus', () => {
  it('first catch with no team: only "Throw cage" (Round 61)', () => {
    const s = startBattle('wild', [], mon(content, 'yeti', 3), bag);
    expect(mainMenu(s).map((c) => c.label)).toEqual(['Throw cage']);
    expect(mainMenu(s)[0]!.pick).toEqual({ kind: 'cage' });
  });

  it('with a team: Fight, Dodge, Cage, Bag, Switch, Run; Avatar has no Cage or Run', () => {
    const wild = startBattle('wild', [mon(content, 'yeti', 5)], mon(content, 'yeti', 3), bag);
    expect(mainMenu(wild).map((c) => c.label)).toEqual(['Fight', 'Dodge', 'Cage (5)', 'Bag', 'Switch', 'Run']);
    const boss = startBattle('boss', [mon(content, 'yeti', 5)], mon(content, 'avatar', 30), bag);
    expect(mainMenu(boss).map((c) => c.label)).toEqual(['Fight', 'Dodge', 'Bag', 'Switch']);
  });

  it('lists moves, usable items and awake teammates', () => {
    const tired = { ...mon(content, 'bushtail', 5), hp: 0 };
    const s = startBattle('wild', [mon(content, 'yeti', 5), tired, mon(content, 'pengwiggle', 5)], mon(content, 'yeti', 3), bag);
    expect(moveMenu(content, s)).toHaveLength(content.monsters.find((m) => m.id === 'yeti')!.moves.length);
    // Everyone awake is at full HP: no potion yet, but the snack can wake Bushtail.
    expect(bagMenu(content, s).map((c) => c.pick)).toEqual([{ kind: 'target', item: 'wake-up-snack' }]);
    expect(targetMenu(content, s, 'wake-up-snack').map((c) => c.pick)).toEqual([{ kind: 'item', item: 'wake-up-snack', target: 1 }]);
    expect(teamMenu(content, s).map((c) => c.pick)).toEqual([{ kind: 'switch', to: 2 }]);
  });

  it('a potion can go to any hurt, awake team monster, not just the one fighting', () => {
    const hurt = { ...mon(content, 'pengwiggle', 5), hp: 3 };
    const s = startBattle('wild', [mon(content, 'yeti', 5), hurt], mon(content, 'yeti', 3), bag);
    expect(bagMenu(content, s).map((c) => c.pick)).toEqual([{ kind: 'target', item: 'potion' }]);
    expect(targetMenu(content, s, 'potion').map((c) => c.pick)).toEqual([{ kind: 'item', item: 'potion', target: 1 }]);
    expect(targetMenu(content, s, 'potion')[0]!.label).toMatch(/^Pengwiggle {2}3\/\d+ HP$/);
  });
});

describe('battle text', () => {
  it('names the wild monster and Avatar', () => {
    const s = startBattle('wild', [mon(content, 'yeti', 5)], mon(content, 'pengwiggle', 3), bag);
    expect(sideName(content, s, 'enemy')).toBe('the wild Pengwiggle');
    expect(sideName(content, s, 'player')).toBe('Yeti');
    const boss = startBattle('boss', [mon(content, 'yeti', 5)], mon(content, 'avatar', 30), bag);
    expect(sideName(content, boss, 'enemy')).toBe('Avatar');
  });

  it('every event of a real turn has a line or a screen change, and damage has no text', () => {
    const s = startBattle('wild', [mon(content, 'yeti', 5)], mon(content, 'pengwiggle', 3), bag);
    const { state, events } = resolveTurn(content, s, { kind: 'move', move: s.player.team[0]!.m.moves[0]! }, scriptedRng([], 0.5));
    const lines = events.map((e) => eventText(content, state, e));
    expect(lines[0]).toMatch(/used .+!$/);
    events.forEach((e, i) => {
      if (e.type === 'damage') expect(lines[i]).toBeNull();
    });
    expect(eventText(content, state, { type: 'end', outcome: 'won' })).toBe('You won!');
    expect(eventText(content, state, { type: 'miss', side: 'enemy', reason: 'colony' })).toBe("Red ants won't fight each other! Switch or run.");
    expect(eventText(content, state, { type: 'end', outcome: 'fled' })).toBe('The wild Pengwiggle ran away!');
    expect(eventText(content, state, { type: 'throw', throw: { result: 'caught', wobbles: 3 } })).toBe('Gotcha! You caught the wild Pengwiggle!');
  });
});

describe('battle sprite size', () => {
  it('squeezes sizes between 56 and 240 px, bigger still looks bigger', () => {
    expect(battleSpriteSize(1)).toBe(72);
    expect(battleSpriteSize(0.25)).toBe(56);
    expect(battleSpriteSize(10)).toBe(228);
    expect(battleSpriteSize(50)).toBe(240);
    expect(battleSpriteSize(4)).toBeGreaterThan(battleSpriteSize(2));
  });
});

describe('battle text names the real ability (Round 69)', () => {
  const content = realContent();
  const bag = { cage: 1 };
  const s = (player: string, enemy: string) => startBattle('wild', [mon(content, player, 10)], mon(content, enemy, 10), bag);

  it('a skip caused by Apex Predator names it; Cute keeps its own line', () => {
    expect(eventText(content, s('mr-toothache', 'dumble'), { type: 'skip', side: 'enemy', reason: 'cute' })).toBe(
      "The wild Dumble won't attack! Mr. Toothache's Apex Predator stopped it.",
    );
    expect(eventText(content, s('peggy', 'dumble'), { type: 'skip', side: 'enemy', reason: 'cute' })).toBe("The wild Dumble can't attack something so cute!");
  });

  it('an element block and a dodge name the ability', () => {
    expect(eventText(content, s('dumble', 'driftlog'), { type: 'miss', side: 'enemy', reason: 'lavaSkin' })).toBe("The wild Driftlog's salt crust blocked it!");
    expect(eventText(content, s('dumble', 'cinderscale'), { type: 'miss', side: 'enemy', reason: 'lavaSkin' })).toBe("The wild Cinderscale's lava skin blocked it!");
    expect(eventText(content, s('dumble', 'leafkite'), { type: 'miss', side: 'enemy', reason: 'slippery' })).toBe("The wild Leafkite's Updraft made it miss!");
    expect(eventText(content, s('dumble', 'pengwiggle'), { type: 'miss', side: 'enemy', reason: 'slippery' })).toBe('The wild Pengwiggle slipped away!');
  });
});
