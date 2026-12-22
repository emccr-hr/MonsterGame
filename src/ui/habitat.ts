// The Monster Book's picture card (Round 105): each monster stands in a little scene of its home.
import type * as Phaser from 'phaser';
import { addSprite } from './sprites';

const HOMES: Record<string, { sky: number; ground: number; props: [string, string] }> = {
  forest: { sky: 0x8fd0f5, ground: 0x5fa84a, props: ['tree', 'leaf'] },
  beach: { sky: 0x7ec8f0, ground: 0xf0d79a, props: ['shell', 'wave'] },
  desert: { sky: 0xffd79a, ground: 0xdca75a, props: ['sun', 'sand'] },
  snowy: { sky: 0xb9dcf5, ground: 0xf4fbff, props: ['iceberg', 'snowflake'] },
  volcano: { sky: 0x5a2f3a, ground: 0x7a4a3a, props: ['lava', 'smoke'] },
  factory: { sky: 0x5b6472, ground: 0x8a93a0, props: ['metal', 'spark'] },
};
const ARENA = { sky: 0x2a2140, ground: 0x4a3a6a, props: ['crystal', 'star'] as [string, string] };

/** Draws the card centered at (x, y). Monsters you have not seen get a dark card with a "?". */
export function habitatCard(scene: Phaser.Scene, biome: string | null, x: number, y: number, w: number, h: number, seen: boolean): Phaser.GameObjects.Container {
  const home = HOMES[biome ?? ''] ?? ARENA;
  const horizon = h * 0.62;
  const sky = scene.add.rectangle(-w / 2, -h / 2, w, horizon, seen ? home.sky : 0x241f3d).setOrigin(0);
  const ground = scene.add.rectangle(-w / 2, -h / 2 + horizon, w, h - horizon, seen ? home.ground : 0x1a1630).setOrigin(0);
  const parts: Phaser.GameObjects.GameObject[] = [sky, ground];
  if (seen) {
    for (const [prop, px, py, size] of [
      [home.props[0], -w * 0.36, -h * 0.02, 40],
      [home.props[0], w * 0.38, 0, 30],
      [home.props[1], w * 0.3, -h * 0.33, 24],
      [home.props[1], -w * 0.18, -h * 0.36, 18],
    ] as const) {
      const o = addSprite(scene, 'fx', prop, px, py, size);
      if (o) parts.push(o.setAlpha(0.85));
    }
    parts.push(scene.add.ellipse(0, h * 0.34, w * 0.42, 14, 0x000000, 0.22));
  } else parts.push(scene.add.text(0, 0, '?', { fontFamily: 'Trebuchet MS, Arial, sans-serif', fontSize: '60px', color: '#6d668f' }).setOrigin(0.5));
  const frame = scene.add.rectangle(0, 0, w, h).setStrokeStyle(3, 0xffd166);
  frame.isFilled = false;
  return scene.add.container(x, y, [...parts, frame]).setDepth(28);
}
