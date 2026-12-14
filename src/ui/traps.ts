// Traps on the map (designer, Round 102): the little box trap sitting on the grass, with a bouncing
// "!" once a monster is in it. The rules are in src/logic/traps.ts; this file only draws them.
import Phaser from 'phaser';
import type { PlacedTrap } from '../logic/game';
import { trapStatus } from '../logic/traps';
import { addSprite } from './sprites';

/** Below the player (5) and wild monsters (4.5), above the ground and decor. */
const DEPTH = 3.5;

/** Draws this map's traps; call again to redraw (it clears the last drawing). */
export function drawTraps(scene: Phaser.Scene, old: Phaser.GameObjects.Container | undefined, traps: readonly PlacedTrap[], T: number, now: number): Phaser.GameObjects.Container {
  old?.destroy();
  const layer = scene.add.container(0, 0).setDepth(DEPTH);
  for (const t of traps) {
    const cx = t.x * T + T / 2;
    const cy = t.y * T + T / 2;
    const box = addSprite(scene, 'item', 'trap', cx, cy + 2, T * 0.8);
    if (box) layer.add(box);
    else layer.add(scene.add.rectangle(cx, cy, T * 0.6, T * 0.5, 0xb07a48).setStrokeStyle(2, 0x3a2410));
    if (trapStatus(t, now).ready) {
      const bang = scene.add
        .text(cx, cy - T * 0.55, '!', { fontFamily: 'sans-serif', fontSize: `${Math.round(T * 0.6)}px`, fontStyle: 'bold', color: '#ffd166', stroke: '#3a2410', strokeThickness: 4 })
        .setOrigin(0.5);
      layer.add(bang);
      scene.tweens.add({ targets: bang, y: bang.y - 6, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }
  return layer;
}
