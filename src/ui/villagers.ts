// Villagers walking around the village (designer, Round 102). Rules and routes: src/logic/villagers.ts.
import Phaser from 'phaser';
import type { Point } from '../logic/tubes';
import { VILLAGERS, villagerRoute, villagerStops } from '../logic/villagers';
import { addCharacter } from './sprites';

/** Just below the player (5), level with wild monsters. */
const DEPTH = 4.5;

/** Puts the villagers in the village and keeps them walking. `open(x, y)`: the tile is ground or path. */
export function startVillagers(scene: Phaser.Scene, width: number, open: (x: number, y: number) => boolean, T: number): void {
  const stops = villagerStops(width, open);
  if (stops.length < 2) return;
  const at = (p: Point) => ({ x: p.x * T + T / 2, y: p.y * T + T + 2 });
  VILLAGERS.kinds.forEach((kind, i) => {
    let here = stops[Math.floor(Math.random() * stops.length)]!;
    const look = addCharacter(scene, kind, at(here).x, at(here).y, T * 1.25);
    if (!look) return;
    look.setDepth(DEPTH);
    const walk = () => {
      if (!look.active) return;
      const to = stops[Math.floor(Math.random() * stops.length)]!;
      const corners = villagerRoute(here, to).slice(1);
      const legs = corners.map((c, k) => {
        const prev = k === 0 ? here : corners[k - 1]!;
        const tiles = Math.abs(c.x - prev.x) + Math.abs(c.y - prev.y);
        return { c, prev, ms: Math.max(1, tiles) * (1000 / VILLAGERS.speed) };
      });
      here = to;
      const chain = scene.tweens.chain({
        targets: look,
        tweens: legs.map(({ c, prev, ms }) => ({
          ...at(c),
          duration: ms,
          onStart: () => {
            if (c.x !== prev.x) look.setFlipX(c.x < prev.x);
          },
        })),
        onComplete: () => scene.time.delayedCall(Phaser.Math.Between(...VILLAGERS.pauseMs), walk),
      });
      if (!legs.length) chain.destroy();
    };
    // A little bounce as they walk, and they don't all set off at once.
    scene.tweens.add({ targets: look, scaleY: look.scaleY * 0.96, duration: 260, yoyo: true, repeat: -1 });
    scene.time.delayedCall(400 + i * 900, walk);
  });
}
