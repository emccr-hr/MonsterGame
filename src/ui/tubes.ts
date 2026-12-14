// Cyborg tubes on the map (designer, Round 100): metal tubes from the Factory's machine to every
// grass patch, and a glowing capsule that slides down one before a cyborg drops out of the nozzle.
// The routes and rules are in src/logic/tubes.ts and src/data/maps; this file only draws them.
import Phaser from 'phaser';
import type { Point, Tube } from '../logic/tubes';

const OUTLINE = 0x2a3038;
const METAL = 0x8a96a4;
const SHINE = 0xd2d9e0;
/** Above the player (5) and wild monsters (4.5): the tubes run overhead. Below weather (10) and the HUD (20). */
const DEPTH = 6;

const px = (p: Point, T: number) => ({ x: p.x * T, y: p.y * T });

/** Draws every tube, its nozzle, and (in Ansonville) the machine they come out of. */
export function drawTubes(scene: Phaser.Scene, tubes: readonly Tube[], T: number, hub?: Point): void {
  const g = scene.add.graphics().setDepth(DEPTH);
  const line = (pts: { x: number; y: number }[], width: number, color: number, alpha = 1, dy = 0) => {
    g.lineStyle(width, color, alpha);
    g.beginPath();
    pts.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y + dy) : g.lineTo(p.x, p.y + dy)));
    g.strokePath();
  };
  const w = Math.max(6, T * 0.22);
  for (const tube of tubes) {
    const pts = tube.path.map((p) => px(p, T));
    line(pts, w + 4, 0x000000, 0.18, 4); // shadow on the ground
    line(pts, w + 3, OUTLINE);
    line(pts, w, METAL);
    line(pts, 2, SHINE, 0.8, -w / 4);
    // Rivets at the bends.
    for (const p of pts.slice(1, -1)) {
      g.fillStyle(OUTLINE, 1).fillCircle(p.x, p.y, w * 0.75);
      g.fillStyle(METAL, 1).fillCircle(p.x, p.y, w * 0.55);
    }
    // The nozzle: a wide mouth pointing down at the grass, with a green light.
    const end = pts[pts.length - 1]!;
    g.fillStyle(OUTLINE, 1).fillTriangle(end.x - w * 1.3, end.y + w * 0.9, end.x + w * 1.3, end.y + w * 0.9, end.x, end.y - w * 0.6);
    g.fillStyle(0x5c6672, 1).fillRect(end.x - w * 1.2, end.y + w * 0.3, w * 2.4, w * 0.6);
    const light = scene.add.circle(end.x + w * 0.9, end.y - w * 0.2, 2.5, 0x5fff8a).setDepth(DEPTH + 0.1);
    scene.tweens.add({ targets: light, alpha: 0.25, duration: 600 + Math.random() * 500, yoyo: true, repeat: -1 });
  }
  if (hub) {
    const c = px(hub, T);
    g.fillStyle(OUTLINE, 1).fillRoundedRect(c.x - T * 1.1, c.y - T * 0.45, T * 2.2, T * 0.9, 6);
    g.fillStyle(0x5c6672, 1).fillRoundedRect(c.x - T, c.y - T * 0.38, T * 2, T * 0.76, 5);
    g.fillStyle(0xc0392b, 1).fillRect(c.x - T, c.y + T * 0.12, T * 2, 4);
    const gear = scene.add.star(c.x - T * 0.5, c.y - T * 0.05, 8, 5, 9, 0xb4bcc6).setDepth(DEPTH + 0.1);
    scene.add.circle(c.x - T * 0.5, c.y - T * 0.05, 3, OUTLINE).setDepth(DEPTH + 0.2);
    scene.tweens.add({ targets: gear, angle: 360, duration: 3000, repeat: -1 });
    const lamp = scene.add.circle(c.x + T * 0.5, c.y - T * 0.08, 5, 0xffd166).setDepth(DEPTH + 0.1);
    scene.tweens.add({ targets: lamp, alpha: 0.3, duration: 500, yoyo: true, repeat: -1 });
  }
}

/** A glowing capsule slides along the tube; `onArrive` runs when it reaches the nozzle. */
export function slideDown(scene: Phaser.Scene, tube: Tube, T: number, ms: number, onArrive: () => void): void {
  const pts = tube.path.map((p) => px(p, T));
  const lengths = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i]!.x, p.y - pts[i]!.y));
  const total = lengths.reduce((a, b) => a + b, 0) || 1;
  const capsule = scene.add.container(pts[0]!.x, pts[0]!.y, [
    scene.add.circle(0, 0, T * 0.22, 0x9fd8ff, 0.35),
    scene.add.circle(0, 0, T * 0.12, 0xe8f6ff),
  ]).setDepth(DEPTH + 0.3);
  const progress = { t: 0 };
  scene.tweens.add({
    targets: progress,
    t: 1,
    duration: ms,
    ease: 'Sine.easeIn',
    onUpdate: () => {
      let d = progress.t * total;
      let i = 0;
      while (i < lengths.length - 1 && d > lengths[i]!) d -= lengths[i++]!;
      const a = pts[i]!;
      const b = pts[i + 1] ?? a;
      const f = lengths[i] ? Math.min(1, d / lengths[i]!) : 1;
      capsule.setPosition(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f);
    },
    onComplete: () => {
      capsule.destroy();
      const end = pts[pts.length - 1]!;
      for (let k = 0; k < 6; k++) {
        const puff = scene.add.circle(end.x, end.y + T * 0.3, 3, 0xdfe6ee, 0.9).setDepth(DEPTH + 0.3);
        const angle = Math.PI / 2 + (k - 2.5) * 0.45;
        scene.tweens.add({ targets: puff, x: end.x + Math.cos(angle) * T * 0.6, y: end.y + T * 0.3 + Math.sin(angle) * T * 0.4, alpha: 0, scale: 2, duration: 420, onComplete: () => puff.destroy() });
      }
      onArrive();
    },
  });
}
