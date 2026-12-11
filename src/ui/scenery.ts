// Scenery (owner, 2026-12-11: "enhance the graphics"): a painted backdrop behind every battle (sky,
// sun, clouds, the place's far-away skyline, the ground) and weather that floats over the map and the
// battles (snow, leaves, sand, embers, sparks). Shapes and tweens only, no image files. Styles per
// place are in sceneryStyle.ts.
import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { mixColor, sceneryFor, weatherLook, type SceneryStyle, type Weather } from './sceneryStyle';

/** A small seeded random, so the same place always gets the same tufts and trees. */
function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

const hash = (text: string) => [...text].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);

/** Where the sky meets the ground behind a battle. */
export const HORIZON = 205;

export interface BackdropColors {
  ground: number;
  encounter: number;
}

/** Paints a battle backdrop for a place. Returns its style (for the weather). */
export function drawBattleBackdrop(scene: Phaser.Scene, biomeId: string, colors: BackdropColors): SceneryStyle {
  const st = sceneryFor(biomeId);
  const rnd = seeded(hash(biomeId));
  const g = scene.add.graphics();

  // Sky: soft bands from the top color down to the horizon color.
  const bands = 24;
  for (let i = 0; i < bands; i++) {
    g.fillStyle(mixColor(st.skyTop, st.skyLow, i / (bands - 1)), 1);
    g.fillRect(0, (HORIZON / bands) * i, GAME_WIDTH, HORIZON / bands + 1);
  }

  if (st.sun !== null) {
    const sun = scene.add.container(GAME_WIDTH * 0.47, 62);
    sun.add([scene.add.circle(0, 0, 46, st.sun, 0.18), scene.add.circle(0, 0, 32, st.sun, 0.35), scene.add.circle(0, 0, 22, st.sun, 1)]);
    scene.tweens.add({ targets: sun.list[0], scale: 1.18, alpha: 0.08, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }
  if (st.clouds !== null) for (let i = 0; i < 3; i++) cloud(scene, st.clouds, 120 + i * 330 + rnd() * 80, 30 + rnd() * 70, 0.7 + rnd() * 0.5, st.skyline === 'volcano' ? 0.5 : 0.85);

  skyline(scene, st, rnd);

  // Ground, a little darker toward the horizon, with tufts in the grass color.
  const dark = Phaser.Display.Color.IntegerToColor(colors.ground).darken(10).color;
  g.fillStyle(colors.ground, 1).fillRect(0, HORIZON, GAME_WIDTH, GAME_HEIGHT - HORIZON);
  g.fillStyle(dark, 1).fillRect(0, HORIZON, GAME_WIDTH, 14);
  g.fillStyle(colors.encounter, 0.55);
  for (let i = 0; i < 46; i++) {
    const x = rnd() * GAME_WIDTH;
    const y = HORIZON + 22 + rnd() * (GAME_HEIGHT - HORIZON - 30);
    const s = 2 + (y - HORIZON) / 60;
    g.fillTriangle(x - s, y, x, y - s * 2.2, x + s, y);
    g.fillTriangle(x + s * 0.6, y, x + s * 1.4, y - s * 1.6, x + s * 2.2, y);
  }
  return st;
}

function cloud(scene: Phaser.Scene, color: number, x: number, y: number, scale: number, alpha: number): void {
  const c = scene.add.container(x, y, [
    scene.add.ellipse(0, 0, 70, 26, color, alpha),
    scene.add.ellipse(-24, 6, 46, 20, color, alpha),
    scene.add.ellipse(26, 5, 50, 22, color, alpha),
    scene.add.ellipse(4, -10, 40, 24, color, alpha),
  ]);
  c.setScale(scale);
  // Drift slowly to the right and wrap around.
  const speed = 9 + scale * 6;
  scene.tweens.add({
    targets: c,
    x: GAME_WIDTH + 80,
    duration: ((GAME_WIDTH + 80 - x) / speed) * 1000,
    onComplete: () => {
      c.x = -80;
      scene.tweens.add({ targets: c, x: GAME_WIDTH + 80, duration: ((GAME_WIDTH + 160) / speed) * 1000, repeat: -1 });
    },
  });
}

/** The far-away scenery along the horizon. */
function skyline(scene: Phaser.Scene, st: SceneryStyle, rnd: () => number): void {
  const g = scene.add.graphics();
  const H = HORIZON;
  switch (st.skyline) {
    case 'trees': {
      for (let x = -20; x < GAME_WIDTH + 40; x += 34 + rnd() * 18) {
        const h = 40 + rnd() * 34;
        const back = rnd() < 0.5;
        g.fillStyle(back ? st.farDark : st.far, 1);
        if (rnd() < 0.5) g.fillTriangle(x - 20, H, x, H - h - 10, x + 20, H);
        else {
          g.fillCircle(x, H - h * 0.6, h * 0.42);
          g.fillCircle(x - 12, H - h * 0.4, h * 0.3);
          g.fillCircle(x + 12, H - h * 0.4, h * 0.3);
        }
      }
      break;
    }
    case 'sea': {
      g.fillStyle(st.far, 1).fillRect(0, H - 42, GAME_WIDTH, 42);
      g.fillStyle(st.farDark, 1).fillRect(0, H - 42, GAME_WIDTH, 6);
      g.fillStyle(0x4f9a4a, 1).fillEllipse(820, H - 44, 120, 26);
      g.fillStyle(0x7a5a3a, 1).fillRect(822, H - 84, 5, 40);
      g.fillStyle(0x3f8f3a, 1).fillEllipse(812, H - 86, 34, 10).fillEllipse(836, H - 86, 34, 10);
      for (let i = 0; i < 9; i++) {
        const wave = scene.add.rectangle(40 + rnd() * (GAME_WIDTH - 80), H - 34 + rnd() * 28, 18 + rnd() * 16, 2, 0xffffff, 0.7);
        scene.tweens.add({ targets: wave, x: wave.x + 14, alpha: 0.15, duration: 1400 + rnd() * 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      break;
    }
    case 'dunes': {
      g.fillStyle(st.farDark, 1);
      for (let x = 0; x < GAME_WIDTH + 200; x += 200 + rnd() * 80) g.fillEllipse(x, H, 300 + rnd() * 120, 70 + rnd() * 40);
      g.fillStyle(st.far, 1);
      for (let x = 100; x < GAME_WIDTH + 200; x += 240 + rnd() * 60) g.fillEllipse(x, H + 6, 260 + rnd() * 100, 50 + rnd() * 30);
      g.fillStyle(0x3f8a4a, 1);
      for (const x of [150 + rnd() * 60, 640 + rnd() * 120]) {
        g.fillRoundedRect(x, H - 50, 10, 50, 4);
        g.fillRoundedRect(x - 12, H - 36, 8, 18, 4).fillRoundedRect(x - 12, H - 24, 16, 6, 3);
        g.fillRoundedRect(x + 14, H - 42, 8, 16, 4).fillRoundedRect(x + 6, H - 30, 16, 6, 3);
      }
      break;
    }
    case 'mountains': {
      for (let x = -60; x < GAME_WIDTH + 100; x += 150 + rnd() * 70) {
        const h = 90 + rnd() * 70;
        const w = 110 + rnd() * 60;
        g.fillStyle(rnd() < 0.5 ? st.farDark : st.far, 1).fillTriangle(x - w, H, x, H - h, x + w, H);
        g.fillStyle(0xffffff, 1).fillTriangle(x - w * 0.28, H - h * 0.72, x, H - h, x + w * 0.28, H - h * 0.72);
      }
      break;
    }
    case 'volcano': {
      g.fillStyle(st.far, 1).fillTriangle(-40, H, 140, H - 60, 330, H);
      g.fillStyle(st.farDark, 1).fillTriangle(230, H, 500, H - 150, 770, H);
      g.fillStyle(st.far, 1).fillTriangle(700, H, 860, H - 70, 1020, H);
      g.fillStyle(0xff4a1a, 1).fillRect(470, H - 152, 60, 10);
      g.fillStyle(0xff7a1a, 1).fillTriangle(488, H - 144, 500, H - 30, 512, H - 144);
      const glow = scene.add.ellipse(500, H - 150, 110, 40, 0xff7a1a, 0.35);
      scene.tweens.add({ targets: glow, alpha: 0.12, scaleX: 1.2, duration: 1100, yoyo: true, repeat: -1 });
      puffs(scene, 500, H - 160, 0x4a3a3a, 0.55);
      break;
    }
    case 'factory': {
      for (let x = 20; x < GAME_WIDTH; x += 90 + rnd() * 60) {
        const h = 40 + rnd() * 60;
        g.fillStyle(rnd() < 0.5 ? st.farDark : st.far, 1).fillRect(x, H - h, 70 + rnd() * 30, h);
        g.fillStyle(0xffe066, 0.8);
        for (let wy = H - h + 10; wy < H - 10; wy += 16) g.fillRect(x + 10, wy, 8, 6).fillRect(x + 30, wy, 8, 6);
      }
      for (const x of [180, 520, 820]) {
        g.fillStyle(st.farDark, 1).fillRect(x, H - 150, 22, 150);
        g.fillStyle(0xc0392b, 1).fillRect(x, H - 140, 22, 8);
        puffs(scene, x + 11, H - 156, 0xb4bcc6, 0.6);
      }
      const gear = scene.add.star(600, H - 120, 8, 16, 26, st.farDark);
      scene.add.circle(600, H - 120, 7, st.skyLow);
      scene.tweens.add({ targets: gear, angle: 360, duration: 6000, repeat: -1 });
      break;
    }
    case 'village': {
      g.fillStyle(st.farDark, 1).fillEllipse(200, H + 10, 520, 110).fillEllipse(820, H + 14, 560, 120);
      g.fillStyle(st.far, 1).fillEllipse(520, H + 16, 620, 90);
      for (const [x, roof] of [[110, 0xc0392b], [250, 0x2f6db5], [610, 0xe0a030], [760, 0x8e44ad]] as const) {
        g.fillStyle(0xfff8ea, 1).fillRect(x, H - 52, 40, 30);
        g.fillStyle(roof, 1).fillTriangle(x - 6, H - 52, x + 20, H - 74, x + 46, H - 52);
        g.fillStyle(0x7a5a3a, 1).fillRect(x + 15, H - 36, 10, 14);
      }
      break;
    }
  }
}

/** Smoke puffs rising from a chimney or a volcano. */
function puffs(scene: Phaser.Scene, x: number, y: number, color: number, alpha: number): void {
  for (let i = 0; i < 4; i++) {
    const p = scene.add.circle(x, y, 9, color, alpha);
    scene.tweens.add({ targets: p, y: y - 70, x: x + 26, scale: 2.4, alpha: 0, duration: 2800, delay: i * 700, repeat: -1 });
  }
}

export interface WeatherOptions {
  /** The area it floats in (screen pixels). Default: the whole screen. */
  area?: { x: number; y: number; w: number; h: number };
  depth?: number;
  /** Stay on screen while the camera moves (the map). */
  fixed?: boolean;
  /** Fewer or more than usual (1 = usual). */
  amount?: number;
}

/** Floating weather that keeps going until the scene ends. */
export function startWeather(scene: Phaser.Scene, weather: Weather, opts: WeatherOptions = {}): void {
  const look = weatherLook(weather);
  const area = opts.area ?? { x: 0, y: 0, w: GAME_WIDTH, h: GAME_HEIGHT };
  const n = Math.round(look.count * (opts.amount ?? 1));
  const rnd = Math.random;
  const bits = Array.from({ length: n }, () => {
    const size = look.size[0] + rnd() * (look.size[1] - look.size[0]);
    const color = look.colors[Math.floor(rnd() * look.colors.length)]!;
    const shape = look.spin ? scene.add.ellipse(0, 0, size * 2, size, color) : scene.add.circle(0, 0, size / 2, color);
    shape.setPosition(area.x + rnd() * area.w, area.y + rnd() * area.h).setDepth(opts.depth ?? 10);
    if (look.outline !== undefined) shape.setStrokeStyle(1, look.outline, 0.8);
    if (opts.fixed) shape.setScrollFactor(0);
    return { shape, speed: 0.6 + rnd() * 0.8, phase: rnd() * Math.PI * 2, spin: (rnd() - 0.5) * 4 };
  });
  let t = 0;
  const step = (_time: number, delta: number) => {
    const dt = Math.min(delta, 100) / 1000;
    t += dt;
    for (const b of bits) {
      const s = b.shape;
      const sway = Math.sin(t * 1.4 + b.phase) * look.drift * 0.4;
      s.x += (look.drift + sway) * b.speed * dt;
      s.y += look.fall * b.speed * dt;
      if (look.spin) s.rotation += b.spin * dt;
      if (look.twinkle) s.setAlpha(0.35 + 0.65 * Math.abs(Math.sin(t * 2 + b.phase)));
      if (s.y > area.y + area.h + 8) s.y = area.y - 8;
      if (s.y < area.y - 8) s.y = area.y + area.h + 8;
      if (s.x > area.x + area.w + 8) s.x = area.x - 8;
      if (s.x < area.x - 8) s.x = area.x + area.w + 8;
    }
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, step);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.UPDATE, step));
}

/** A gentle up-and-down "breathing" bob for a monster standing in battle. */
export function idleBob(scene: Phaser.Scene, sprite: Phaser.GameObjects.Container, delay = 0): void {
  const parts = [...sprite.list];
  const tween = scene.tweens.add({ targets: parts, y: '-=3', duration: 900, delay, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  sprite.once(Phaser.GameObjects.Events.DESTROY, () => tween.remove());
}

/** A little puff of snow, sand or dust where the player just stepped (owner, 2026-12-11). */
export function footPuff(scene: Phaser.Scene, x: number, y: number, ground: number): void {
  const color = Phaser.Display.Color.IntegerToColor(ground).darken(14).color;
  for (const dx of [-5, 5]) {
    const p = scene.add.circle(x + dx, y, 3, color, 0.8).setDepth(4);
    scene.tweens.add({ targets: p, x: x + dx * 2.2, y: y - 4, scale: 1.8, alpha: 0, duration: 380, ease: 'Quad.easeOut', onComplete: () => p.destroy() });
  }
}

/** Monsters that walk across the title screen. */
export const TITLE_PARADE = ['peggy', 'dumble', 'anti-ant', 'yeti', 'camelump', 'frostpaw', 'mr-toothache', 'tombstone', 'fire-dragon'] as const;
