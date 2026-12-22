// Every attack and every monster has its own animation (owner, Round 105).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { attackFx, attackFxFile, monsterFxOf, moveFxOf } from '../../../src/data/attackFx';
import { realContent } from '../helpers';

const content = realContent();
const hasArt = (group: string, id: string) => existsSync(join(__dirname, '../../../src/assets/sprites', group, `${id}.svg`));

/** Ids that share a recipe, to name them when the test fails. */
function twins(all: Record<string, unknown>): string[] {
  const seen = new Map<string, string>();
  const out: string[] = [];
  for (const [id, fx] of Object.entries(all)) {
    const key = JSON.stringify(fx);
    if (seen.has(key)) out.push(`${id} = ${seen.get(key)}`);
    else seen.set(key, id);
  }
  return out;
}

describe('attack animations', () => {
  it('every move has its own recipe, and no recipe is left over', () => {
    expect(Object.keys(attackFx.moves).sort()).toEqual(content.moves.map((m) => m.id).sort());
    expect(twins(attackFx.moves)).toEqual([]);
  });

  it('every monster has its own wind-up; cyborgs use their original', () => {
    const originals = content.monsters.filter((m) => !m.cyborgOf);
    expect(Object.keys(attackFx.monsters).sort()).toEqual(originals.map((m) => m.id).sort());
    expect(twins(attackFx.monsters)).toEqual([]);
    const cyborg = content.monsters.find((m) => m.cyborgOf === 'yeti')!;
    expect(monsterFxOf(cyborg)).toBe(attackFx.monsters.yeti);
  });

  it('every picture a recipe uses exists', () => {
    for (const [id, fx] of Object.entries({ ...attackFx.moves, ...attackFx.monsters })) expect(hasArt('fx', fx.prop), `${id}: sprites/fx/${fx.prop}.svg`).toBe(true);
  });

  it('a move that works on its user stays with its user', () => {
    for (const [id, fx] of Object.entries(attackFx.moves)) if (fx.travel === 'orbit' || fx.travel === 'rise') expect(fx.impact, id).toBe('none');
    // ...and a move that does damage always shows a hit.
    for (const m of content.moves) if (m.power !== 'none') expect(moveFxOf(m.id).impact, m.id).not.toBe('none');
  });

  it('rejects a made-up motion, and gives new content a plain animation', () => {
    expect(attackFxFile.safeParse({ moves: { bite: { motion: 'moonwalk', travel: 'none', prop: 'star', impact: 'burst' } }, monsters: {} }).success).toBe(false);
    expect(moveFxOf('brand-new-move').motion).toBe('lunge');
    expect(monsterFxOf({ id: 'brand-new-monster' }).windup).toBe('crouch');
  });
});

describe('battle icons', () => {
  it('every element, main menu choice and condition has a picture', () => {
    const elements = new Set(content.moves.map((m) => `el-${m.element ?? 'none'}`));
    for (const id of [...elements, 'fight', 'dodge', 'bag', 'switch', 'run', 'burned', 'frozen', 'asleep', 'strong', 'weak', 'shielded', 'digging']) expect(hasArt('ui', id), id).toBe(true);
  });
});
