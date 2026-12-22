// Little pictures beside words (Round 105): menu rows, battle choices, condition badges, monsters in lists.
import type * as Phaser from 'phaser';
import type { Combatant } from '../logic/battle';
import type { MenuChoice } from '../logic/battleUi';
import { content } from '../data';
import { drawMonster } from './monsterArt';
import { addSprite } from './sprites';

type Drawn = Phaser.GameObjects.Image | Phaser.GameObjects.Container | undefined;
/** Draws the picture for row `i` of a list. */
export type RowIcon = (i: number, x: number, y: number, size: number) => Drawn;

export const uiRowIcon = (scene: Phaser.Scene, idOf: (i: number) => string | undefined): RowIcon => (i, x, y, size) => {
  const id = idOf(i);
  return id ? addSprite(scene, 'ui', id, x, y, size) : undefined;
};
export const itemRowIcon = (scene: Phaser.Scene, idOf: (i: number) => string | undefined): RowIcon => (i, x, y, size) => {
  const id = idOf(i);
  return id ? addSprite(scene, 'item', id, x, y, size) : undefined;
};
export const monsterRowIcon = (scene: Phaser.Scene, of: (i: number) => { species: string } | undefined): RowIcon => (i, x, y, size) => {
  const m = of(i);
  return m ? drawMonster(scene, { species: m.species }, x, y, size) : undefined;
};

/** The picture for a battle choice: the move's element, the item, the monster, or the action. */
export function choiceIcon(scene: Phaser.Scene, choice: MenuChoice, team: Combatant[], x: number, y: number, size: number): Drawn {
  const p = choice.pick;
  switch (p.kind) {
    case 'move':
      return addSprite(scene, 'ui', `el-${content.moves.find((m) => m.id === p.move)?.element ?? 'none'}`, x, y, size);
    case 'cage':
      return addSprite(scene, 'item', 'cage', x, y, size);
    case 'item':
      return team[p.target] ? drawMonster(scene, { species: team[p.target]!.m.species }, x, y, size) : undefined;
    case 'target':
      return addSprite(scene, 'item', p.item, x, y, size);
    case 'switch':
      return team[p.to] ? drawMonster(scene, { species: team[p.to]!.m.species }, x, y, size) : undefined;
    case 'team':
      return addSprite(scene, 'ui', 'switch', x, y, size);
    default:
      return addSprite(scene, 'ui', p.kind, x, y, size);
  }
}

/** Which condition badges a monster shows by its HP bar. */
export function badgesFor(c: Combatant): string[] {
  const all: [boolean, string][] = [
    [c.m.burned > 0, 'burned'],
    [c.frozen, 'frozen'],
    [c.sleeping, 'asleep'],
    [c.boost > 0, 'strong'],
    [c.weakened > 0, 'weak'],
    [c.shelled, 'shielded'],
    [c.digging, 'digging'],
  ];
  return all.filter(([on]) => on).map(([, id]) => id);
}
