// Plays the attack recipes in src/data/attackFx.json (owner, Round 105). An attack is: the monster's
// own wind-up (with bits in its own colors), the move's body motion, whatever flies across, and the
// hit. playAttack returns when the hit lands, so the battle can show the damage at that moment.
import * as Phaser from 'phaser';
import type { MonsterFx, MoveFx } from '../data/attackFx';
import { addSprite } from './sprites';

const DEPTH = 40;
type Sprite = Phaser.GameObjects.Container;
type Step = Record<string, unknown> & { duration: number };
interface Spot {
  x: number;
  y: number;
}

export interface AttackOptions {
  sprite: Sprite;
  target?: Sprite;
  from: Spot;
  to: Spot;
  move: MoveFx;
  monster: MonsterFx;
  /** The attacker's body and accent colors, for its trail. */
  colors: [number, number];
  cyborg?: boolean;
  /** False when the attack misses: everything plays but the hit. */
  lands: boolean;
  /** 1 = normal, 0.5 = the battle's 2x speed. */
  pace: number;
}

/** Stays bright, then fades at the end, whatever the easing of the movement. */
const FADE = { from: 1, to: 0, ease: 'Cubic.easeIn' };

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** One picture from sprites/fx (or a star if the file is missing). */
function bit(scene: Phaser.Scene, prop: string, x: number, y: number, size: number): Phaser.GameObjects.Image | Phaser.GameObjects.Star {
  return (addSprite(scene, 'fx', prop, x, y, size) ?? scene.add.star(x, y, 5, size * 0.2, size * 0.45, 0xffd166)).setDepth(DEPTH);
}

/** Tweens an object, then removes it. `scale` is relative to its drawn size. */
function fly(scene: Phaser.Scene, o: Phaser.GameObjects.Image | Phaser.GameObjects.Shape, cfg: Record<string, unknown> & { duration: number }, scale?: number): void {
  const s = scale === undefined ? {} : { scaleX: o.scaleX * scale, scaleY: o.scaleY * scale };
  scene.tweens.add({ targets: o, ...s, ...cfg, onComplete: () => o.destroy() });
}

// ---- Bodies: every motion starts and ends at the monster's spot, even if it is cut short ------------

const HOME = 'fxHome';
const RUNNING = 'fxRunning';
type Running = { stop(): unknown; isPlaying(): boolean };

/** Remembers where a battle monster stands. */
export function setHome(sprite: Sprite, at: Spot): void {
  sprite.setData(HOME, { ...at });
}

/** Stops any attack motion and puts the monster back on its spot, upright and full size. */
export function settle(sprite: Sprite): void {
  for (const t of (sprite.getData(RUNNING) as Running[] | undefined) ?? []) {
    // Cut off while sneaking or underground: it must not stay invisible.
    if (t.isPlaying()) sprite.setAlpha(1);
    t.stop();
  }
  sprite.setData(RUNNING, []);
  const home = sprite.getData(HOME) as Spot | undefined;
  if (home) sprite.setPosition(home.x, home.y);
  sprite.setAngle(0).setScale(1);
}

/** A small push (knocked back, hopping aside). If an attack is already moving the body, that motion wins. */
export function nudge(scene: Phaser.Scene, sprite: Sprite, steps: Step[]): void {
  const busy = ((sprite.getData(RUNNING) as Running[] | undefined) ?? []).some((t) => t.isPlaying());
  if (!busy) perform(scene, sprite, steps);
}

/** Runs body steps one after another. Settles first, so motions never pile up. */
function perform(scene: Phaser.Scene, sprite: Sprite, steps: Step[]): void {
  settle(sprite);
  sprite.setData(RUNNING, [scene.tweens.chain({ targets: sprite, tweens: steps, onComplete: () => sprite.active && settle(sprite) })]);
}

/** Each monster's own way of getting ready (about a quarter second). */
function windupSteps(kind: MonsterFx['windup'], h: Spot, d: number): Step[] {
  const t = 80;
  const rest = { x: h.x, y: h.y, angle: 0, scaleX: 1, scaleY: 1, duration: t };
  switch (kind) {
    case 'crouch': return [{ scaleY: 0.78, scaleX: 1.1, y: h.y + 10, duration: t * 2 }, rest];
    case 'hop': return [{ y: h.y - 22, duration: t, ease: 'Quad.easeOut' }, { y: h.y, scaleY: 0.9, duration: t }, rest];
    case 'wag': return [{ angle: 9, duration: t * 0.7 }, { angle: -9, duration: t }, { angle: 9, duration: t }, rest];
    case 'flap': return [{ scaleX: 1.2, y: h.y - 14, duration: t }, { scaleX: 0.85, duration: t * 0.7 }, { scaleX: 1.2, y: h.y - 20, duration: t }, rest];
    case 'rise': return [{ y: h.y - 18, scaleY: 1.12, duration: t * 2 }, rest];
    case 'rock': return [{ angle: -16, duration: t }, { angle: 16, duration: t * 1.4 }, rest];
    case 'sway': return [{ x: h.x - 14, angle: -8, duration: t }, { x: h.x + 14, angle: 8, duration: t * 1.4 }, rest];
    case 'stretch': return [{ scaleX: 0.84, scaleY: 1.24, y: h.y - 12, duration: t * 2 }, rest];
    case 'sidestep': return [{ x: h.x - 24, duration: t }, { x: h.x + 18, duration: t * 1.3 }, rest];
    case 'snapback': return [{ x: h.x - 30 * d, angle: -12 * d, duration: t * 2 }, rest];
    case 'inflate': return [{ scaleX: 1.28, scaleY: 1.28, duration: t * 2 }, rest];
    case 'shiver': return [{ x: h.x - 6, duration: 40 }, { x: h.x + 6, duration: 40 }, { x: h.x - 6, duration: 40 }, { x: h.x + 6, duration: 40 }, rest];
    case 'glow': return [{ scaleX: 1.1, scaleY: 1.1, alpha: 0.55, duration: t }, { alpha: 1, duration: t }, rest];
    case 'twirl': return [{ angle: 360, duration: t * 2.6 }, { ...rest, duration: 20 }];
    case 'hover': return [{ y: h.y - 26, x: h.x - 8 * d, duration: t * 2, ease: 'Sine.easeOut' }, rest];
    case 'beat': return [{ scaleX: 1.14, duration: t * 0.7 }, { scaleX: 1, duration: t * 0.7 }, { scaleX: 1.14, duration: t * 0.7 }, rest];
    case 'squish': return [{ scaleX: 1.35, scaleY: 0.62, y: h.y + 18, duration: t * 2 }, rest];
    case 'roar': return [{ angle: -10 * d, scaleX: 1.16, scaleY: 1.16, y: h.y - 8, duration: t * 2, ease: 'Back.easeOut' }, rest];
  }
}

/** The move's body motion: `pre` ends at the moment of the hit (or the shot), `post` goes home. */
function motionSteps(kind: MoveFx['motion'], h: Spot, to: Spot, d: number): { pre: Step[]; post: Step[]; contact: boolean } {
  const by = { x: to.x - 85 * d, y: to.y + 12 };
  const home = { x: h.x, y: h.y, angle: 0, scaleX: 1, scaleY: 1, alpha: 1, duration: 200, ease: 'Quad.easeOut' };
  // It stays on the other monster for a moment, so you see the contact.
  const hit = (pre: Step[], post: Step[] = [home]) => ({ pre, post: [{ angle: '+=0', duration: 110 }, ...post], contact: true });
  const stay = (pre: Step[], post: Step[] = [{ ...home, duration: 160 }]) => ({ pre, post, contact: false });
  switch (kind) {
    case 'lunge': return hit([{ ...by, duration: 170, ease: 'Quad.easeIn' }]);
    case 'snap': return hit([{ x: h.x - 18 * d, duration: 70 }, { ...by, scaleX: 1.12, duration: 110, ease: 'Expo.easeIn' }]);
    case 'charge': return hit([{ x: h.x - 34 * d, duration: 110 }, { x: to.x - 45 * d, y: to.y + 14, angle: 7 * d, duration: 200, ease: 'Cubic.easeIn' }]);
    case 'slam': return hit([{ x: (h.x + to.x) / 2, y: Math.min(h.y, to.y) - 90, duration: 170, ease: 'Quad.easeOut' }, { x: to.x - 25 * d, y: to.y - 14, scaleY: 0.88, duration: 120, ease: 'Quad.easeIn' }]);
    case 'flop': return hit([{ x: to.x - 20 * d, y: to.y - 130, duration: 220, ease: 'Quad.easeOut' }, { y: to.y, angle: 85 * d, scaleX: 1.15, duration: 120, ease: 'Quad.easeIn' }], [{ angle: 0, duration: 90 }, home]);
    case 'dive': return hit([{ y: -120, x: h.x + 40 * d, duration: 170, ease: 'Quad.easeIn' }, { x: to.x - 150 * d, duration: 1 }, { x: to.x - 25 * d, y: to.y, angle: 32 * d, duration: 150, ease: 'Quad.easeIn' }]);
    case 'roll': return hit([{ x: to.x - 45 * d, y: to.y + 18, angle: 540 * d, duration: 320, ease: 'Quad.easeIn' }], [{ x: h.x, y: h.y, angle: 0, duration: 260 }]);
    case 'spin': return hit([{ x: by.x, y: by.y, angle: 360 * d, duration: 240 }], [{ ...home, angle: 720 * d }]);
    case 'swing': return hit([{ angle: -24 * d, x: h.x - 10 * d, duration: 90 }, { ...by, angle: 26 * d, duration: 130, ease: 'Quad.easeIn' }]);
    case 'kick': return hit([{ x: by.x - 15 * d, y: by.y - 50, duration: 150, ease: 'Quad.easeOut' }, { ...by, angle: -38 * d, duration: 90 }]);
    case 'hop': return hit([{ x: (h.x + by.x) / 2, y: (h.y + by.y) / 2 - 50, duration: 110, ease: 'Quad.easeOut' }, { ...by, scaleY: 0.85, duration: 110, ease: 'Quad.easeIn' }]);
    case 'sneak': return hit([{ alpha: 0, duration: 130 }, { x: to.x + 80 * d, y: to.y + 6, duration: 1 }, { alpha: 1, duration: 90 }, { x: to.x + 30 * d, duration: 80, ease: 'Quad.easeIn' }], [{ alpha: 0, duration: 110 }, { x: h.x, y: h.y, duration: 1 }, { alpha: 1, duration: 110 }]);
    case 'float': return hit([{ alpha: 0.45, y: h.y - 24, duration: 90 }, { x: to.x + 25 * d, y: to.y - 10, duration: 260, ease: 'Sine.easeInOut' }]);
    case 'burrow': return hit([{ y: h.y + 60, scaleY: 0.25, alpha: 0, duration: 140 }, { x: to.x - 40 * d, y: to.y + 60, duration: 1 }, { y: to.y - 25, scaleY: 1.15, alpha: 1, duration: 130, ease: 'Back.easeOut' }]);
    case 'recoil': return stay([{ x: h.x - 8 * d, scaleX: 0.9, duration: 90 }], [{ x: h.x - 26 * d, angle: -7 * d, duration: 80 }, home]);
    case 'puff': return stay([{ scaleX: 1.2, scaleY: 1.2, x: h.x - 10 * d, duration: 140 }], [{ scaleX: 0.94, scaleY: 0.94, x: h.x + 14 * d, duration: 110 }, home]);
    case 'shake': return stay([{ angle: -11, duration: 45 }, { angle: 11, duration: 60 }, { angle: -11, duration: 60 }], [{ angle: 9, duration: 60 }, home]);
    case 'flap': return stay([{ scaleX: 1.25, y: h.y - 22, duration: 80 }, { scaleX: 0.8, duration: 70 }], [{ scaleX: 1.25, y: h.y - 30, duration: 90 }, { scaleX: 0.85, duration: 80 }, home]);
    case 'stomp': return stay([{ y: h.y - 55, duration: 130, ease: 'Quad.easeOut' }, { y: h.y + 8, scaleY: 0.82, scaleX: 1.12, duration: 80, ease: 'Quad.easeIn' }]);
    case 'flicker': return stay([{ alpha: 0.2, duration: 40 }, { alpha: 1, duration: 40 }, { alpha: 0.2, duration: 40 }, { alpha: 1, duration: 40 }]);
    case 'melt': return stay([{ scaleY: 0.35, scaleX: 1.45, y: h.y + 40, duration: 200 }], [{ scaleY: 1.15, scaleX: 0.92, y: h.y - 10, duration: 170 }, home]);
    case 'hide': return stay([{ scaleX: 0.74, scaleY: 0.66, y: h.y + 20, duration: 170, ease: 'Back.easeIn' }], [{ ...home, duration: 260, delay: 220 }]);
    case 'still': return stay([{ scaleX: 1.07, scaleY: 1.07, duration: 120 }]);
  }
}

// ---- What flies across -------------------------------------------------------------------------------

/** How long until each kind of shot arrives (ms at normal speed). */
const TRAVEL_MS: Record<MoveFx['travel'], number> = { none: 0, orbit: 0, rise: 0, shot: 260, triple: 280, lob: 340, spray: 260, stream: 270, beam: 200, whip: 190, rings: 330, ground: 270, wave: 360, wind: 300, spiral: 340, storm: 330, rain: 280, pillar: 210 };

/** Sends the move's picture across. */
function travel(scene: Phaser.Scene, kind: MoveFx['travel'], prop: string, from: Spot, to: Spot, d: number, k: number): void {
  const a = { x: from.x + 40 * d, y: from.y - 6 };
  const angle = Phaser.Math.RadToDeg(Math.atan2(to.y - a.y, to.x - a.x));
  const later = (ms: number, fn: () => void) => void scene.time.delayedCall(ms * k, fn);
  const one = (size: number, cfg: Record<string, unknown>, at: Spot = a, ms = 260, scale?: number) => fly(scene, bit(scene, prop, at.x, at.y, size), { duration: ms * k, ...cfg }, scale);
  switch (kind) {
    case 'none':
      return;
    case 'shot':
      one(50, { x: to.x, y: to.y, angle: 540 * d, ease: 'Quad.easeIn' });
      return;
    case 'triple':
      for (const dy of [-60, 0, 60]) {
        const o = bit(scene, prop, a.x, a.y + dy, 48).setAngle(angle + 90);
        fly(scene, o, { x: to.x, y: to.y + dy * 0.3, duration: 280 * k, ease: 'Quad.easeIn' });
      }
      return;
    case 'lob': {
      const o = bit(scene, prop, a.x, a.y, 50);
      const top = Math.min(a.y, to.y) - 110;
      scene.tweens.add({ targets: o, x: to.x, duration: 340 * k });
      scene.tweens.add({ targets: o, angle: 400 * d, duration: 340 * k });
      scene.tweens.chain({ targets: o, tweens: [{ y: top, duration: 170 * k, ease: 'Quad.easeOut' }, { y: to.y, duration: 170 * k, ease: 'Quad.easeIn' }], onComplete: () => o.destroy() });
      return;
    }
    case 'spray':
      for (let i = 0; i < 11; i++) one(rand(20, 34), { x: to.x + rand(-60, 60), y: to.y + rand(-60, 60), angle: rand(-300, 300), delay: i * 14 * k }, a, 240);
      return;
    case 'stream':
      for (let i = 0; i < 13; i++) one(rand(18, 26), { x: to.x + rand(-14, 14), y: to.y + rand(-14, 14), angle: rand(-200, 200), delay: i * 26 * k }, { x: a.x, y: a.y + rand(-6, 6) }, 230, 2);
      return;
    case 'beam': {
      const len = Math.hypot(to.x - a.x, to.y - a.y);
      for (const [w, color, alpha] of [[34, 0xffffff, 0.45], [14, 0xffffff, 0.95]] as const) {
        const b = scene.add.rectangle(a.x, a.y, len, w, color, alpha).setOrigin(0, 0.5).setAngle(angle).setDepth(DEPTH - 1).setScale(0, 1);
        scene.tweens.chain({ targets: b, tweens: [{ scaleX: 1, duration: 150 * k }, { scaleY: 0, duration: 240 * k, delay: 90 * k }], onComplete: () => b.destroy() });
      }
      for (let i = 0; i < 9; i++) one(28, { x: to.x, y: to.y, angle: 180, delay: i * 28 * k }, a, 180);
      return;
    }
    case 'whip': {
      for (let i = 0; i < 12; i++) {
        const t = (i + 1) / 12;
        later(i * 14, () => {
          const o = bit(scene, prop, a.x + (to.x - a.x) * t, a.y + (to.y - a.y) * t - Math.sin(t * Math.PI) * 70, 30).setAngle(angle);
          fly(scene, o, { alpha: 0, duration: 240 * k, delay: (12 - i) * 8 * k });
        });
      }
      return;
    }
    case 'rings':
      for (let i = 0; i < 4; i++) {
        const c = scene.add.circle(a.x, a.y, 16).setStrokeStyle(5, 0xffffff, 0.95).setDepth(DEPTH - 1).setVisible(false);
        c.isFilled = false;
        fly(scene, c, { x: to.x, y: to.y, alpha: 0.2, duration: 320 * k, delay: i * 70 * k, onStart: () => c.setVisible(true) }, 5);
        one(30, { x: to.x + rand(-40, 40), y: to.y + rand(-50, 50), delay: i * 70 * k }, a, 340);
      }
      return;
    case 'ground':
      for (let i = 0; i < 9; i++) {
        const t = (i + 1) / 9;
        later(i * 28, () => {
          const y = from.y + 66 + (to.y - from.y) * t;
          const o = bit(scene, prop, a.x + (to.x - a.x) * t, y, 36 + i * 3);
          scene.tweens.chain({ targets: o, tweens: [{ y: y - 34, duration: 100 * k, ease: 'Quad.easeOut' }, { y: y + 8, alpha: 0, duration: 200 * k }], onComplete: () => o.destroy() });
        });
      }
      return;
    case 'wave': {
      const o = bit(scene, prop, a.x - 70 * d, a.y + 10, 190);
      if (d < 0 && 'setFlipX' in o) o.setFlipX(true);
      fly(scene, o, { x: to.x + 60 * d, y: to.y, alpha: { from: 1, to: 0.75 }, duration: 420 * k, ease: 'Sine.easeIn' });
      return;
    }
    case 'wind':
      for (let i = 0; i < 9; i++) one(rand(30, 48), { x: to.x + 80 * d, y: to.y + rand(-60, 60), alpha: 0.2, delay: i * 26 * k }, { x: a.x, y: a.y + rand(-50, 50) }, 320);
      return;
    case 'spiral':
      for (let i = 0; i < 12; i++) {
        const o = bit(scene, prop, a.x, a.y, 28);
        const go = { t: 0 };
        scene.tweens.add({
          targets: go, t: 1, duration: 340 * k, delay: i * 18 * k,
          onUpdate: () => {
            const r = Math.sin(go.t * Math.PI) * 60;
            const w = go.t * 9 + i * 1.05;
            o.setPosition(a.x + (to.x - a.x) * go.t + Math.cos(w) * r * 0.4, a.y + (to.y - a.y) * go.t + Math.sin(w) * r).setAngle(w * 57);
          },
          onComplete: () => o.destroy(),
        });
      }
      return;
    case 'storm':
      for (let i = 0; i < 20; i++) one(rand(24, 46), { x: to.x + 260 * d, y: rand(0, 330), angle: rand(-500, 500), delay: i * 16 * k }, { x: a.x - 260 * d, y: rand(-20, 300) }, 460);
      return;
    case 'rain':
      for (let i = 0; i < 9; i++) {
        const x = to.x + rand(-70, 70);
        one(rand(34, 52), { y: to.y + rand(-10, 50), angle: rand(-60, 60), delay: i * 34 * k, ease: 'Quad.easeIn' }, { x: x - 30 * d, y: -40 }, 260);
      }
      return;
    case 'pillar': {
      const p = scene.add.rectangle(to.x, 0, 120, to.y + 70, 0xffe066, 0.8).setOrigin(0.5, 0).setStrokeStyle(6, 0xff9a1e).setDepth(DEPTH - 1).setScale(0, 1);
      scene.tweens.chain({ targets: p, tweens: [{ scaleX: 1, duration: 200 * k, ease: 'Back.easeOut' }, { scaleX: 0, alpha: 0, duration: 220 * k, delay: 180 * k }], onComplete: () => p.destroy() });
      one(110, { angle: 180, alpha: 0 }, { x: to.x, y: 40 }, 600);
      return;
    }
    case 'orbit':
      for (let i = 0; i < 6; i++) {
        const o = bit(scene, prop, from.x, from.y, 34);
        const go = { t: 0 };
        scene.tweens.add({
          targets: go, t: 1, duration: 720 * k,
          onUpdate: () => {
            const w = go.t * Math.PI * 3 + (i / 6) * Math.PI * 2;
            o.setPosition(from.x + Math.cos(w) * 85, from.y + Math.sin(w) * 34 - go.t * 26).setAlpha(go.t > 0.7 ? (1 - go.t) / 0.3 : 1);
          },
          onComplete: () => o.destroy(),
        });
      }
      return;
    case 'rise':
      for (let i = 0; i < 6; i++) one(26 + i * 4, { x: from.x + 20 * d + i * 9 * d, y: from.y - 130, alpha: 0, delay: i * 90 * k }, { x: from.x + 15 * d + rand(-14, 14), y: from.y - 40 }, 620);
      return;
  }
}

// ---- What it looks like when it lands ----------------------------------------------------------------

function strike(scene: Phaser.Scene, kind: MoveFx['impact'], prop: string, from: Spot, to: Spot, d: number, k: number, target?: Sprite): void {
  const { x, y } = to;
  const at = (dx: number, dy: number, size: number, name = prop) => bit(scene, name, x + dx, y + dy, size);
  const out = (n: number, dist: number, size: number, extra: Record<string, unknown> = {}, name = prop) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(0, 0.4);
      fly(scene, at(0, 0, size, name), { x: x + Math.cos(a) * dist * rand(0.8, 1.2), y: y + Math.sin(a) * dist * rand(0.7, 1.1), angle: rand(-250, 250), alpha: FADE, duration: 520 * k, ease: 'Cubic.easeOut', ...extra }, 0.6);
    }
  };
  const pow = (size: number, color = 0xffd166) => {
    const s = scene.add.star(x, y, 9, size * 0.3, size * 0.6, 0xffffff).setStrokeStyle(5, color).setDepth(DEPTH - 1).setScale(0.3);
    scene.tweens.chain({ targets: s, tweens: [{ scale: 1.1, duration: 110 * k, ease: 'Back.easeOut' }, { alpha: 0, scale: 1.3, duration: 180 * k }], onComplete: () => s.destroy() });
  };
  const body = (steps: Step[]) => target && perform(scene, target, steps.map((s) => ({ ...s, duration: s.duration * k })));
  switch (kind) {
    case 'none':
      return;
    case 'burst':
      pow(80);
      out(10, 95, 32);
      return;
    case 'punch': {
      pow(84);
      fly(scene, at(-46 * d, 0, 74), { x: x + 8 * d, alpha: FADE, duration: 480 * k, ease: 'Expo.easeOut' });
      out(6, 90, 20, {}, 'star');
      return;
    }
    case 'poke':
      [[-24, -20], [20, 4], [-6, 26]].forEach(([dx, dy], i) => {
        scene.time.delayedCall(i * 75 * k, () => {
          fly(scene, at(dx! - 34 * d, dy!, 44), { x: x + dx!, alpha: FADE, duration: 240 * k, ease: 'Expo.easeOut' });
          fly(scene, at(dx!, dy!, 22, 'star'), { alpha: 0, angle: 90, duration: 260 * k }, 1.8);
        });
      });
      return;
    case 'jaws': {
      const up = at(0, -72, 110);
      const down = at(0, 72, 110);
      if ('setFlipY' in down) down.setFlipY(true);
      for (const [o, sy] of [[up, -1], [down, 1]] as const)
        scene.tweens.chain({ targets: o, tweens: [{ y: y + 22 * sy, duration: 110 * k, ease: 'Expo.easeIn' }, { y: y + 38 * sy, duration: 70 * k }, { y: y + 22 * sy, duration: 60 * k }, { alpha: 0, duration: 150 * k }], onComplete: () => o.destroy() });
      out(5, 80, 16, {}, 'star');
      return;
    }
    case 'clamp': {
      const l = at(-78, 0, 72);
      const r = at(78, 0, 72);
      if ('setFlipX' in l) l.setFlipX(true);
      for (const [o, sx] of [[l, -1], [r, 1]] as const)
        scene.tweens.chain({ targets: o, tweens: [{ x: x + 26 * sx, duration: 120 * k, ease: 'Expo.easeIn' }, { x: x + 26 * sx, duration: 130 * k }, { alpha: 0, duration: 140 * k }], onComplete: () => o.destroy() });
      body([{ scaleX: 0.78, duration: 130, delay: 100 * k }, { scaleX: 1, duration: 130 }]);
      return;
    }
    case 'claws':
      for (let i = 0; i < 3; i++) {
        const s = scene.add.triangle(x - 30 + i * 30, y - 46, 0, 0, 13, 4, -14, 92, 0xffffff).setStrokeStyle(3, 0xc0304a).setOrigin(0, 0).setDepth(DEPTH).setScale(1, 0);
        scene.tweens.chain({ targets: s, tweens: [{ scaleY: 1, duration: 110 * k, delay: i * 45 * k }, { alpha: 0, duration: 240 * k }], onComplete: () => s.destroy() });
      }
      fly(scene, at(-20 * d, -56, 48), { x: x + 24 * d, y: y + 50, alpha: FADE, duration: 340 * k });
      return;
    case 'slash': {
      const s = at(0, 0, 150, 'slash');
      if (d < 0 && 'setFlipX' in s) s.setFlipX(true);
      s.setAngle(-50 * d);
      fly(scene, s, { angle: 45 * d, alpha: FADE, duration: 440 * k, ease: 'Cubic.easeOut' });
      if (prop !== 'slash') out(7, 90, 34);
      return;
    }
    case 'splash':
      for (let i = 0; i < 12; i++) {
        const o = at(rand(-14, 14), 10, rand(18, 32));
        const dx = rand(-95, 95);
        scene.tweens.add({ targets: o, x: x + dx, angle: dx, duration: 560 * k });
        scene.tweens.chain({ targets: o, tweens: [{ y: y - rand(50, 110), duration: 230 * k, ease: 'Quad.easeOut' }, { y: y + 66, alpha: 0.2, duration: 330 * k, ease: 'Quad.easeIn' }], onComplete: () => o.destroy() });
      }
      return;
    case 'blaze':
      for (let i = 0; i < 9; i++) fly(scene, at(-60 + i * 15, rand(24, 48), rand(28, 50), i % 3 ? 'flame' : prop), { y: y - rand(30, 90), alpha: FADE, duration: 600 * k, delay: (i % 4) * 45 * k }, 0.7);
      return;
    case 'freeze': {
      const ice = scene.add.rectangle(x, y, 136, 136, 0xbfe9ff, 0.55).setStrokeStyle(5, 0xffffff).setDepth(DEPTH - 1).setScale(0.6);
      scene.tweens.chain({ targets: ice, tweens: [{ scale: 1, duration: 120 * k, ease: 'Back.easeOut' }, { alpha: 0, duration: 240 * k, delay: 180 * k }], onComplete: () => ice.destroy() });
      out(8, 100, 30, { delay: 160 * k });
      out(5, 80, 22, { delay: 300 * k }, 'ice-shard');
      return;
    }
    case 'shock': {
      const e = scene.add.ellipse(x, y + 62, 90, 24).setStrokeStyle(7, 0xffffff).setDepth(DEPTH - 1);
      e.isFilled = false;
      fly(scene, e, { alpha: 0, duration: 420 * k, ease: 'Cubic.easeOut' }, 3.2);
      for (let i = 0; i < 8; i++) fly(scene, at(-70 + i * 20, 56, 30), { y: y - rand(10, 60), angle: rand(-120, 120), alpha: FADE, duration: 440 * k, ease: 'Quad.easeOut' });
      scene.cameras.main.shake(180 * k, 0.007);
      return;
    }
    case 'squash':
      fly(scene, at(0, -130, 96), { y: y - 36, alpha: { from: 1, to: 0.7 }, duration: 170 * k, ease: 'Quad.easeIn' });
      body([{ scaleY: 0.45, scaleX: 1.35, y: y + 34, duration: 110 }, { scaleY: 0.45, scaleX: 1.35, duration: 120 }, { scaleY: 1.1, scaleX: 0.95, y, duration: 130 }, { scaleY: 1, scaleX: 1, duration: 80 }]);
      out(6, 100, 22, { delay: 100 * k }, 'star');
      scene.cameras.main.shake(140 * k, 0.005);
      return;
    case 'spin':
      body([{ angle: 360 * d, duration: 380 }]);
      for (let i = 0; i < 9; i++) {
        const o = at(0, 0, 32);
        const go = { t: 0 };
        scene.tweens.add({ targets: go, t: 1, duration: 520 * k, onUpdate: () => o.setPosition(x + Math.cos(go.t * 9 + i * 0.7) * (40 + go.t * 60), y + 50 - go.t * 120 + Math.sin(go.t * 9 + i * 0.7) * 20).setAlpha(1 - go.t * 0.8), onComplete: () => o.destroy() });
      }
      return;
    case 'pop':
      fly(scene, at(0, 0, 60), { alpha: FADE, duration: 260 * k, ease: 'Quad.easeOut' }, 2.8);
      out(9, 100, 20, { duration: 380 * k });
      return;
    case 'cloud':
      for (let i = 0; i < 9; i++) fly(scene, at(rand(-60, 60), rand(-45, 45), rand(40, 66)), { y: `-=${rand(10, 40)}`, x: `+=${rand(-25, 25)}`, alpha: { from: 0.95, to: 0 }, duration: 720 * k, delay: i * 30 * k }, 1.4);
      return;
    case 'bury':
      for (let i = 0; i < 9; i++) fly(scene, at(-68 + i * 17, 74, 56), { y: y + 34 - Math.sin((i / 8) * Math.PI) * 56, alpha: FADE, duration: 760 * k, ease: 'Expo.easeOut' });
      body([{ y: y + 30, scaleY: 0.7, duration: 160 }, { y: y + 30, duration: 220 }, { y, scaleY: 1, duration: 140 }]);
      return;
    case 'tangle':
      for (let r = 0; r < 3; r++)
        for (let i = 0; i < 5; i++) {
          const w = (i / 5) * Math.PI * 2 + r;
          const o = at(Math.cos(w) * 130, -34 + r * 34, 34);
          scene.tweens.chain({ targets: o, tweens: [{ x: x + Math.cos(w) * 54, y: y - 34 + r * 34 + Math.sin(w) * 12, duration: 200 * k }, { alpha: 0, duration: 260 * k, delay: 180 * k }], onComplete: () => o.destroy() });
        }
      body([{ scaleX: 0.84, duration: 160, delay: 160 * k }, { scaleX: 1, duration: 160 }]);
      return;
    case 'drain':
      pow(70, 0x5fdc7a);
      for (let i = 0; i < 9; i++) fly(scene, at(rand(-30, 30), rand(-30, 30), 26, i % 3 === 0 ? 'heart' : prop), { x: from.x + rand(-16, 16), y: from.y + rand(-16, 16), duration: 420 * k, delay: i * 32 * k, ease: 'Sine.easeIn' }, 0.7);
      return;
    case 'dim': {
      const dark = scene.add.circle(x, y, 84, 0x3a1a4a, 0.5).setDepth(DEPTH - 1);
      fly(scene, dark, { alpha: 0, duration: 620 * k });
      for (let i = 0; i < 6; i++) fly(scene, at(-55 + i * 22, -70, 30), { y: y + 44, alpha: FADE, duration: 560 * k, delay: i * 35 * k, ease: 'Sine.easeIn' });
      return;
    }
  }
}

// ---- The whole attack ----------------------------------------------------------------------------------

/** Plays an attack. Returns how many ms from now the hit lands. */
export function playAttack(scene: Phaser.Scene, o: AttackOptions): number {
  const { sprite, from, to, move, pace: k } = o;
  const d = to.x > from.x ? 1 : -1;
  const wind = windupSteps(o.monster.windup, from, d);
  const { pre, post, contact } = motionSteps(move.motion, from, to, d);
  const self = move.travel === 'orbit' || move.travel === 'rise';
  // A move on itself stays home, whatever its motion.
  const go = self && contact ? [{ y: from.y - 34, duration: 130, ease: 'Quad.easeOut' }, { y: from.y, duration: 110, ease: 'Quad.easeIn' }] : pre;
  const len = (steps: Step[]) => steps.reduce((n, s) => n + s.duration + ((s.delay as number | undefined) ?? 0), 0);
  const steps = [...wind, ...go, ...(self && contact ? [] : post)];
  perform(scene, sprite, steps.map((s) => ({ ...s, duration: Math.max(1, s.duration * k), ...(s.delay ? { delay: (s.delay as number) * k } : {}) })));

  // The wind-up: the monster's own little picture, and puffs in its own colors.
  const bits = [o.monster.prop, o.monster.prop, o.monster.prop, ...(o.cyborg ? ['spark', 'metal'] : [])];
  bits.forEach((p, i) => {
    const a = -Math.PI / 2 + (i - (bits.length - 1) / 2) * 0.7;
    fly(scene, bit(scene, p, from.x + Math.cos(a) * 40, from.y + Math.sin(a) * 40, 26), { x: from.x + Math.cos(a) * 100, y: from.y + Math.sin(a) * 90, angle: 120 * d, alpha: FADE, duration: 480 * k, ease: 'Cubic.easeOut' });
  });
  const start = len(wind);
  scene.time.addEvent({
    delay: 45 * k,
    repeat: Math.min(12, Math.floor((start + len(go)) / 45)),
    callback: () => {
      if (!sprite.active) return;
      const c = scene.add.circle(sprite.x + rand(-26, 26), sprite.y + rand(10, 50), rand(5, 10), o.colors[Math.random() < 0.6 ? 0 : 1], 0.8).setStrokeStyle(2, 0x2a2030, 0.6).setDepth(DEPTH - 2);
      fly(scene, c, { alpha: 0, duration: 320 * k }, 0.3);
    },
  });

  // Body attacks take what flies with them; shots leave when the body motion peaks.
  const launch = start + (contact ? 0 : len(go));
  scene.time.delayedCall(launch * k, () => travel(scene, move.travel, move.prop, from, to, d, k));
  const hitAt = Math.max(start + len(go), launch + TRAVEL_MS[move.travel]) * k;
  if (o.lands) scene.time.delayedCall(hitAt, () => strike(scene, move.impact, move.prop, from, to, d, k, o.target?.active ? o.target : undefined));
  return hitAt;
}

// ---- Things that used to have no picture (Round 105) ---------------------------------------------------

/** Small pictures floating off a monster: hearts, Zs, arrows, snowflakes. */
export function floatUp(scene: Phaser.Scene, group: 'fx' | 'ui', id: string, x: number, y: number, dir: 1 | -1 = 1): void {
  for (let i = 0; i < 5; i++) {
    const o = addSprite(scene, group, id, x - 50 + i * 25, y + (dir > 0 ? 20 : -70), 30)?.setDepth(DEPTH + 1);
    if (o) fly(scene, o, { y: o.y - 90 * dir, alpha: FADE, duration: 800, delay: i * 70, ease: 'Sine.easeOut' });
  }
}

/** A shiny dome while a monster hides in its shell. */
export function shellDome(scene: Phaser.Scene, x: number, y: number): void {
  const dome = scene.add.circle(x, y, 82, 0x9fd8ff, 0.35).setStrokeStyle(5, 0xffffff).setDepth(DEPTH).setScale(0.2);
  scene.tweens.chain({ targets: dome, tweens: [{ scale: 1, duration: 200, ease: 'Back.easeOut' }, { alpha: 0, duration: 400, delay: 300 }], onComplete: () => dome.destroy() });
}

/** Level up: light rays, stars and "LEVEL UP!". */
export function levelUpBurst(scene: Phaser.Scene, x: number, y: number, level: number): void {
  for (let i = 0; i < 10; i++) {
    const ray = scene.add.triangle(x, y, 0, 0, 11, 130, -11, 130, 0xffe066, 0.55).setOrigin(0, 0).setAngle(i * 36).setDepth(DEPTH - 2);
    fly(scene, ray, { angle: i * 36 + 60, alpha: 0, duration: 1000 });
  }
  floatUp(scene, 'fx', 'star', x, y);
  const t = scene.add.text(x, y - 90, `LEVEL ${level}!`, { fontFamily: 'Trebuchet MS, Arial, sans-serif', fontSize: '30px', fontStyle: 'bold', color: '#ffd166', stroke: '#2a2030', strokeThickness: 6 }).setOrigin(0.5).setDepth(DEPTH + 3).setScale(0.3);
  scene.tweens.chain({ targets: t, tweens: [{ scale: 1.15, duration: 200, ease: 'Back.easeOut' }, { y: y - 120, alpha: 0, duration: 500, delay: 450 }], onComplete: () => t.destroy() });
}

/** An item drops onto a monster (potion, snack). */
export function itemDrop(scene: Phaser.Scene, item: string, x: number, y: number): void {
  const o = addSprite(scene, 'item', item, x, y - 130, 48)?.setDepth(DEPTH);
  if (o) fly(scene, o, { y: y - 20, angle: 25, alpha: { from: 1, to: 0.6 }, duration: 380, ease: 'Bounce.easeOut' });
}

/** Battle start: two dark curtains open. */
export function openCurtains(scene: Phaser.Scene, width: number, height: number): void {
  for (const s of [-1, 1]) {
    const c = scene.add.rectangle(width / 2, height / 2, width / 2 + 2, height, 0x14112b).setOrigin(s < 0 ? 1 : 0, 0.5).setDepth(DEPTH + 10);
    fly(scene, c, { x: width / 2 + s * (width / 2 + 10), duration: 380, ease: 'Cubic.easeInOut' });
  }
}

/** Celebration around a spot on the map: rising pictures and a ring. */
export function mapCheer(scene: Phaser.Scene, id: string, x: number, y: number): void {
  const ring = scene.add.circle(x, y, 14).setStrokeStyle(4, 0xffffff, 0.9).setDepth(8);
  ring.isFilled = false;
  fly(scene, ring, { alpha: 0, duration: 600 }, 4);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const o = addSprite(scene, 'fx', id, x, y, 20)?.setDepth(8);
    if (o) fly(scene, o, { x: x + Math.cos(a) * 58, y: y + Math.sin(a) * 44 - 28, angle: 90, alpha: FADE, duration: 950, ease: 'Cubic.easeOut' });
  }
}
