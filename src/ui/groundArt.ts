// The painted ground of every map (Round 106): soft-edged grass, paths, ponds and walls with texture
// and small details, drawn once into one picture when the map opens. What looks like what, per place,
// is LOOKS.
import * as Phaser from 'phaser';
import { paletteAt, zoneAt, type GameMap } from '../data/maps';
import { charAt, height, kindOf, width, type TileKind } from '../world/grid';
import { outlines, spotRandom, type Pt } from './blobs';
import { RENDER_SCALE } from './display';

type Ctx = CanvasRenderingContext2D;
type Detail = (c: Ctx, x: number, y: number, r: number) => void;

const INK = '#2a2030';
const css = (n: number, a = 1) => `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
/** Lighter (t > 0) or darker (t < 0) by a share of the way to white or black. */
function shade(n: number, t: number): number {
  const to = t > 0 ? 255 : 0;
  const ch = (s: number) => Math.round(((n >> s) & 255) + (to - ((n >> s) & 255)) * Math.abs(t));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

// ---- Small details, each around (x, y), about 10 px --------------------------------------------------

const dot = (c: Ctx, x: number, y: number, r: number, fill: string) => {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
};
const oval = (c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, line?: string) => {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (line) {
    c.strokeStyle = line;
    c.lineWidth = 1;
    c.stroke();
  }
};
const line = (c: Ctx, color: string, w: number, ...p: number[]) => {
  c.beginPath();
  c.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!);
  c.strokeStyle = color;
  c.lineWidth = w;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.stroke();
};

const flower = (petal: string): Detail => (c, x, y) => {
  line(c, '#3f7d2f', 1.4, x, y + 6, x, y);
  for (let i = 0; i < 5; i++) dot(c, x + Math.cos(i * 1.257) * 2.6, y - 1 + Math.sin(i * 1.257) * 2.6, 1.9, petal);
  dot(c, x, y - 1, 1.6, '#ffd84a');
};
const pebbles = (fill: string, edge: string): Detail => (c, x, y, r) => {
  oval(c, x, y, 4, 2.8, fill, edge);
  if (r > 0.4) oval(c, x + 6, y + 2, 2.4, 1.8, fill, edge);
};
const mushroom: Detail = (c, x, y) => {
  c.fillStyle = '#f5ead0';
  c.fillRect(x - 1.5, y, 3, 5);
  c.beginPath();
  c.arc(x, y + 0.5, 4.5, Math.PI, 0);
  c.closePath();
  c.fillStyle = '#d8483a';
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 0.8;
  c.stroke();
  dot(c, x - 1.6, y - 1.6, 0.9, '#fff');
  dot(c, x + 1.8, y - 1.2, 0.8, '#fff');
};
const clover = (color: string): Detail => (c, x, y) => {
  for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2.6]] as const) dot(c, x + dx, y + dy, 2, color);
};
const shell: Detail = (c, x, y, r) => {
  c.beginPath();
  c.moveTo(x, y + 4);
  c.arc(x, y, 4.6, Math.PI * 0.95, Math.PI * 2.05);
  c.closePath();
  c.fillStyle = r > 0.5 ? '#ffb8a8' : '#fff1e0';
  c.fill();
  c.strokeStyle = '#b8806a';
  c.lineWidth = 0.9;
  c.stroke();
  for (const dx of [-2.4, 0, 2.4]) line(c, '#d89a86', 0.7, x, y + 3, x + dx, y - 3);
};
const starfish: Detail = (c, x, y) => {
  c.beginPath();
  for (let i = 0; i < 10; i++) c.lineTo(x + Math.sin((i * Math.PI) / 5) * (i % 2 ? 2 : 5), y - Math.cos((i * Math.PI) / 5) * (i % 2 ? 2 : 5));
  c.closePath();
  c.fillStyle = '#ff9a5a';
  c.fill();
  c.strokeStyle = '#b85a2a';
  c.lineWidth = 0.9;
  c.stroke();
};
/** Two soft wavy lines: wind on sand or snow. */
const ripples = (color: string): Detail => (c, x, y) => {
  for (const dy of [0, 5]) {
    c.beginPath();
    c.moveTo(x - 9, y + dy);
    c.quadraticCurveTo(x - 4, y + dy - 3.5, x, y + dy);
    c.quadraticCurveTo(x + 5, y + dy + 3.5, x + 10, y + dy);
    c.strokeStyle = color;
    c.lineWidth = 1.5;
    c.lineCap = 'round';
    c.stroke();
  }
};
const crack = (color: string, glow?: string): Detail => (c, x, y, r) => {
  const p = [x - 8, y - 3, x - 3, y, x + 1, y - 4 * r, x + 5, y + 2, x + 9, y + 1];
  if (glow) line(c, glow, 5, ...p);
  line(c, color, 1.6, ...p);
  line(c, color, 1.2, x + 1, y - 4 * r, x + 3, y - 7);
};
const bone: Detail = (c, x, y) => {
  line(c, '#b8a88a', 3.6, x - 4, y + 1.5, x + 4, y - 1.5);
  line(c, '#fffaf0', 2.2, x - 4, y + 1.5, x + 4, y - 1.5);
  for (const s of [-1, 1]) for (const d of [-1.4, 1.4]) dot(c, x + s * 4.6, y - s * 1.6 + d, 1.6, '#fffaf0');
};
const snowMound: Detail = (c, x, y) => {
  oval(c, x, y + 3, 9, 4, '#cfe2f2');
  oval(c, x - 1, y + 1.6, 8, 3.8, '#ffffff');
};
const twinkle: Detail = (c, x, y) => {
  line(c, '#9fd0f5', 1.3, x - 4, y, x + 4, y);
  line(c, '#9fd0f5', 1.3, x, y - 4, x, y + 4);
};
const ashRock: Detail = (c, x, y) => {
  c.beginPath();
  c.moveTo(x - 6, y + 4);
  c.lineTo(x - 3, y - 3);
  c.lineTo(x + 2, y - 4);
  c.lineTo(x + 6, y + 4);
  c.closePath();
  c.fillStyle = '#3a2424';
  c.fill();
  c.strokeStyle = '#1c0f0f';
  c.lineWidth = 1;
  c.stroke();
  line(c, '#6a4a46', 1.2, x - 2, y - 1, x + 2, y - 2);
};
const bolt: Detail = (c, x, y) => {
  dot(c, x, y, 3, '#7a8490');
  dot(c, x - 0.5, y - 0.5, 2, '#d4dae2');
  line(c, '#5c6672', 0.9, x - 1.4, y, x + 1.4, y);
};
const vent: Detail = (c, x, y) => {
  c.fillStyle = '#5c6672';
  c.fillRect(x - 8, y - 5, 16, 11);
  for (let i = 0; i < 3; i++) line(c, '#2c323a', 1.6, x - 5, y - 2 + i * 3, x + 5, y - 2 + i * 3);
};
const oilSpot: Detail = (c, x, y) => {
  oval(c, x, y, 7, 3.6, 'rgba(40,36,48,.45)');
  oval(c, x - 1.5, y - 0.6, 3, 1.3, 'rgba(150,120,210,.5)');
};

// ---- What grows on encounter ground -------------------------------------------------------------------

/** A tuft of three curved blades. */
const tuft = (tall: number): Tuft => (c, x, y, base, r) => {
  const h = tall * (0.8 + r * 0.4);
  for (const [dx, lean, t] of [[-3, -4, -0.28], [3, 4, -0.2], [0, 1, 0.16]] as const) {
    c.beginPath();
    c.moveTo(x + dx - 1.4, y);
    c.quadraticCurveTo(x + dx, y - h * 0.6, x + dx + lean, y - h * (dx ? 0.85 : 1));
    c.quadraticCurveTo(x + dx + 1.6, y - h * 0.4, x + dx + 1.6, y);
    c.closePath();
    c.fillStyle = css(shade(base, t));
    c.fill();
  }
};
const snowTuft: Tuft = (c, x, y, base) => {
  oval(c, x, y, 7, 3.6, css(shade(base, -0.14)));
  oval(c, x - 0.6, y - 1.8, 6.4, 3.8, css(shade(base, 0.6)));
};
const ashTuft: Tuft = (c, x, y, base, r) => {
  tuft(9)(c, x, y, shade(base, -0.35), r);
  if (r > 0.7) dot(c, x + 1, y - 9, 1.4, '#ff9a3a');
};
/** Raised marks on a steel floor plate. */
const plate: Tuft = (c, x, y, base, r) => {
  const s = r > 0.5 ? 1 : -1;
  line(c, css(shade(base, -0.28)), 2.6, x - 4, y - 3 * s + 1, x + 4, y + 3 * s + 1);
  line(c, css(shade(base, 0.3)), 2, x - 4, y - 3 * s, x + 4, y + 3 * s);
};
type Tuft = (c: Ctx, x: number, y: number, base: number, r: number) => void;

interface Look {
  details: Detail[];
  /** Share of plain ground tiles with a detail. */
  rate: number;
  tuft: Tuft;
  wall: 'hedge' | 'rock' | 'ice' | 'metal';
}
const GREEN: Look = { details: [flower('#ffffff'), flower('#ffb3d1'), flower('#ffe27a'), clover('#5f9e3f'), pebbles('#c9c2b0', '#8a8472'), mushroom], rate: 0.17, tuft: tuft(12), wall: 'hedge' };
const LOOKS: Record<string, Look> = {
  forest: GREEN,
  beach: { details: [shell, starfish, ripples('#d9c896'), ripples('#d9c896'), pebbles('#d8d0c0', '#a89a80')], rate: 0.15, tuft: tuft(10), wall: 'rock' },
  desert: { details: [ripples('#dfb758'), ripples('#dfb758'), pebbles('#d8a860', '#9a6a30'), crack('#c99a45'), bone], rate: 0.16, tuft: tuft(8), wall: 'rock' },
  snowy: { details: [snowMound, snowMound, ripples('#d3e4f2'), twinkle, pebbles('#c4d6e6', '#8fa8bf')], rate: 0.16, tuft: snowTuft, wall: 'ice' },
  volcano: { details: [crack('#ffb04a', 'rgba(255,90,20,.35)'), crack('#2f1818'), ashRock, pebbles('#7a4e48', '#2f1818')], rate: 0.16, tuft: ashTuft, wall: 'rock' },
  factory: { details: [bolt, bolt, vent, oilSpot], rate: 0.13, tuft: plate, wall: 'metal' },
};

// ---- Painting -------------------------------------------------------------------------------------------

/** Paints a map's ground and shows it at the bottom of the scene. */
export function drawGround(scene: Phaser.Scene, map: GameMap, T: number): void {
  const [w, h] = [width(map), height(map)];
  // One picture for the whole map; graphics cards take pictures up to 4096 px.
  const k = Math.min(RENDER_SCALE, 4096 / (Math.max(w, h) * T));
  const key = `ground:${map.id}`;
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const texture = scene.textures.createCanvas(key, Math.round(w * T * k), Math.round(h * T * k));
  if (!texture) return;
  const c = texture.getContext();
  c.scale(k, k);
  paintGround(c, map, T);
  texture.refresh();
  scene.add.image(0, 0, key).setOrigin(0).setDisplaySize(w * T, h * T).setDepth(-1);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.textures.remove(key));
}

function paintGround(c: Ctx, map: GameMap, T: number): void {
  const [w, h] = [width(map), height(map)];
  // Tiles past the edge continue the nearest one, so shapes run off the map instead of rounding at its border.
  const cx = (x: number) => Math.max(0, Math.min(w - 1, x));
  const cy = (y: number) => Math.max(0, Math.min(h - 1, y));
  const kind = (x: number, y: number): TileKind => kindOf(charAt(map, { x: cx(x), y: cy(y) })) ?? 'wall';
  const pal = (x: number, y: number) => paletteAt(map, cx(x), cy(y));
  const placeOf = (x: number, y: number) => zoneAt(map, cx(x), cy(y)) ?? map.biome ?? 'ansonville';
  const lookOf = (x: number, y: number) => LOOKS[placeOf(x, y)] ?? GREEN;
  const tiles: Pt[] = [];
  for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) tiles.push({ x, y });

  /** The soft outline around some tiles. Steel floors keep straight edges. */
  const shape = (inside: (x: number, y: number) => boolean, straight = false): Path2D => {
    const path = new Path2D();
    for (const loop of outlines(inside, -1, -1, w + 1, h + 1)) {
      const pts = loop.map((p) => ({
        x: p.x * T + (straight ? 0 : (spotRandom(p.x, p.y, 1) - 0.5) * 9),
        y: p.y * T + (straight ? 0 : (spotRandom(p.x, p.y, 2) - 0.5) * 9),
      }));
      const n = pts.length;
      const corner = (i: number) => {
        const [a, b] = [loop[(i + n - 1) % n]!, loop[(i + 1) % n]!];
        return a.x !== b.x && a.y !== b.y;
      };
      const mid = (i: number) => ({ x: (pts[i % n]!.x + pts[(i + 1) % n]!.x) / 2, y: (pts[i % n]!.y + pts[(i + 1) % n]!.y) / 2 });
      const start = mid(n - 1);
      path.moveTo(start.x, start.y);
      for (let i = 0; i < n; i++) {
        const [p, m] = [pts[i]!, mid(i)];
        if (straight && corner(i)) path.arcTo(p.x, p.y, m.x, m.y, 7);
        else if (straight) path.lineTo(p.x, p.y);
        else path.quadraticCurveTo(p.x, p.y, m.x, m.y);
      }
      path.closePath();
    }
    return path;
  };
  /** Paints tiles color by color (Ansonville's areas each have their own). */
  const byColor = (inside: (x: number, y: number) => boolean, colorOf: (x: number, y: number) => number, paint: (path: Path2D, color: number, place: string) => void) => {
    const groups = new Map<string, { color: number; place: string }>();
    for (const t of tiles) if (inside(t.x, t.y)) groups.set(`${colorOf(t.x, t.y)}`, { color: colorOf(t.x, t.y), place: placeOf(t.x, t.y) });
    for (const g of groups.values()) paint(shape((x, y) => inside(x, y) && colorOf(x, y) === g.color, g.place === 'factory'), g.color, g.place);
  };

  // 1. Ground, one color per area, then big soft patches so it isn't flat.
  c.fillStyle = css(map.palette.ground);
  c.fillRect(0, 0, w * T, h * T);
  byColor(() => true, (x, y) => pal(x, y).ground, (path, color) => {
    c.fillStyle = c.strokeStyle = css(color);
    c.lineWidth = 12; // fills the slivers where three areas meet
    c.stroke(path);
    c.fill(path);
  });
  for (const t of tiles) {
    const r = spotRandom(t.x, t.y, 3);
    if (r > 0.3) continue;
    const [x, y, size] = [(t.x + spotRandom(t.x, t.y, 4)) * T, (t.y + spotRandom(t.x, t.y, 5)) * T, T * (1.2 + r * 5)];
    const g = c.createRadialGradient(x, y, 0, x, y, size);
    const base = pal(t.x, t.y).ground;
    // Light places (sand, snow) only get a faint shade, or the patches look like dirt.
    const bright = ((base >> 8) & 255) > 200;
    const tone = shade(base, r > 0.15 ? 0.45 : bright ? -0.09 : -0.4);
    g.addColorStop(0, css(tone, bright ? 0.32 : 0.2));
    g.addColorStop(1, css(tone, 0));
    c.fillStyle = g;
    c.fillRect(x - size, y - size, size * 2, size * 2);
  }
  // Steel floors are made of plates.
  for (const t of tiles) {
    if (placeOf(t.x, t.y) !== 'factory' || (t.x + t.y * 2) % 2) continue;
    c.strokeStyle = css(shade(pal(t.x, t.y).ground, -0.16));
    c.lineWidth = 1.2;
    c.strokeRect(t.x * T, t.y * T, T * 2, T * 2);
  }

  // 2. Paths: a darker edge, a worn lighter middle, and stones.
  // A plain tile where paths meet (the square under a village shop) is path too, so they join up.
  const paved = (x: number, y: number) => ['path', 'exit'].includes(kind(x, y));
  const isPath = (x: number, y: number) => paved(x, y) || (kind(x, y) === 'ground' && [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => paved(x + dx!, y + dy!)).length >= 2);
  byColor(isPath, (x, y) => pal(x, y).path, (path, color) => {
    c.strokeStyle = css(shade(color, -0.24));
    c.lineWidth = 5;
    c.stroke(path);
    c.fillStyle = css(color);
    c.fill(path);
    c.save();
    c.clip(path);
    c.strokeStyle = css(shade(color, -0.1));
    c.lineWidth = 9;
    c.stroke(path);
    for (const t of tiles) {
      if (!isPath(t.x, t.y) || pal(t.x, t.y).path !== color) continue;
      for (let i = 0; i < 3; i++) {
        const [r, sx, sy] = [spotRandom(t.x, t.y, 20 + i), spotRandom(t.x, t.y, 30 + i), spotRandom(t.x, t.y, 40 + i)];
        if (placeOf(t.x, t.y) === 'factory') continue;
        oval(c, (t.x + sx) * T, (t.y + sy) * T, 2.5 + r * 4, 1.8 + r * 2.4, css(shade(color, r > 0.5 ? 0.2 : -0.1)));
      }
    }
    c.restore();
  });

  // 3. Ponds: a wet shore, foam, deeper in the middle. (Waves and bubbles move on top: drawWater.)
  const isWater = (x: number, y: number) => kind(x, y) === 'water';
  byColor(isWater, (x, y) => pal(x, y).water, (path, color, place) => {
    const rim = place === 'volcano' ? 0x2a1210 : place === 'factory' ? 0x4a525c : shade(pal(0, 0).ground, -0.22);
    c.strokeStyle = css(rim);
    c.lineWidth = 9;
    c.stroke(path);
    c.fillStyle = css(color);
    c.fill(path);
    c.save();
    c.clip(path);
    for (const [lw, t] of [[26, 0.12], [14, 0.24]] as const) {
      c.strokeStyle = css(shade(color, t));
      c.lineWidth = lw;
      c.stroke(path);
    }
    c.strokeStyle = place === 'volcano' ? '#ffd166' : place === 'factory' ? '#14121a' : place === 'desert' ? '#f3dca0' : 'rgba(255,255,255,.85)';
    c.lineWidth = 5;
    c.stroke(path);
    c.restore();
  });

  // 4. Encounter ground: a shaded edge, then rows of tufts. The top row pokes out past the edge.
  const isWild = (x: number, y: number) => kind(x, y) === 'encounter';
  // It runs under the arena too, so no bare ground shows at the arena's round corners.
  byColor((x, y) => ['encounter', 'arena', 'arenaGate'].includes(kind(x, y)), (x, y) => pal(x, y).encounter, (path, color) => {
    c.save();
    c.translate(0, 3);
    c.fillStyle = 'rgba(0,0,0,.16)';
    c.fill(path);
    c.restore();
    c.fillStyle = css(color);
    c.fill(path);
    c.strokeStyle = css(shade(color, -0.2));
    c.lineWidth = 2.5;
    c.stroke(path);
  });
  for (const t of tiles) {
    if (!isWild(t.x, t.y)) continue;
    const [color, look, steel] = [pal(t.x, t.y).encounter, lookOf(t.x, t.y), placeOf(t.x, t.y) === 'factory'];
    for (let row = 0; row < 2; row++)
      for (let col = 0; col < 2; col++) {
        const s = row * 2 + col;
        const wob = (n: number) => (steel ? 0 : (spotRandom(t.x, t.y, n + s) - 0.5) * 8);
        look.tuft(c, (t.x + 0.26 + col * 0.5) * T + wob(50), (t.y + 0.42 + row * 0.48) * T + wob(60), color, steel ? (t.x + t.y + s + row) % 2 : spotRandom(t.x, t.y, 70 + s));
      }
  }

  // 5. Small details on open ground, away from anything else.
  for (const t of tiles) {
    if (kind(t.x, t.y) !== 'ground' || isPath(t.x, t.y)) continue;
    const look = lookOf(t.x, t.y);
    if (spotRandom(t.x, t.y, 6) > look.rate) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => ['water', 'wall', 'pen', 'arena', 'gate', 'belt'].includes(kind(t.x + dx!, t.y + dy!)))) continue;
    const pick = look.details[Math.floor(spotRandom(t.x, t.y, 7) * look.details.length)]!;
    pick(c, (t.x + 0.3 + spotRandom(t.x, t.y, 8) * 0.4) * T, (t.y + 0.3 + spotRandom(t.x, t.y, 9) * 0.4) * T, spotRandom(t.x, t.y, 10));
  }

  // 6. A flat color under the belt, whose own picture goes on top.
  for (const t of tiles) {
    if (kind(t.x, t.y) !== 'belt') continue;
    c.fillStyle = '#3c4148';
    c.fillRect(t.x * T, t.y * T, T + 0.5, T + 0.5);
  }

  // 7. Walls: a shadow, the body, then bushes, boulders, ice blocks or steel panels.
  const isWall = (x: number, y: number) => kind(x, y) === 'wall';
  byColor(isWall, (x, y) => pal(x, y).wall, (path, color, place) => {
    c.save();
    c.translate(0, 6);
    c.fillStyle = 'rgba(0,0,0,.22)';
    c.fill(path);
    c.restore();
    c.fillStyle = css(color);
    c.fill(path);
    c.strokeStyle = css(shade(color, -0.4));
    c.lineWidth = 2.5;
    c.stroke(path);
    const style = (LOOKS[place] ?? GREEN).wall;
    for (const t of tiles) if (isWall(t.x, t.y) && pal(t.x, t.y).wall === color) wallTile(c, style, t, T, color);
  });
}

function wallTile(c: Ctx, style: Look['wall'], t: Pt, T: number, color: number): void {
  const [x, y] = [t.x * T, t.y * T];
  const [dark, light, edge] = [css(shade(color, -0.14)), css(shade(color, 0.16)), css(shade(color, -0.4))];
  if (style === 'metal') {
    c.fillStyle = light;
    c.fillRect(x + 2, y + 3, T - 4, T - 8);
    c.fillStyle = dark;
    c.fillRect(x + 2, y + T - 9, T - 4, 6);
    for (const [bx, by] of [[6, 7], [T - 6, 7]] as const) dot(c, x + bx, y + by, 1.6, css(shade(color, 0.45)));
    return;
  }
  for (let i = 0; i < 2; i++) {
    const [r, sx, sy] = [spotRandom(t.x, t.y, 80 + i), spotRandom(t.x, t.y, 90 + i), spotRandom(t.x, t.y, 95 + i)];
    const [px, py, size] = [x + (i * 0.5 + 0.12 + sx * 0.26) * T, y + (0.3 + sy * 0.42) * T, 8 + r * 5];
    if (style === 'hedge') {
      dot(c, px, py, size + 1.2, edge);
      dot(c, px, py, size, css(shade(color, 0.08)));
      dot(c, px - size * 0.3, py - size * 0.35, size * 0.45, light);
    } else {
      // Boulders and ice blocks: a chipped outline with a bright top.
      const n = 6;
      const at = (j: number, k: number) => [px + Math.cos((j / n) * Math.PI * 2 + r) * size * k * 1.15, py + Math.sin((j / n) * Math.PI * 2 + r) * size * k * 0.85] as const;
      c.beginPath();
      for (let j = 0; j < n; j++) c.lineTo(...at(j, 0.85 + spotRandom(t.x * 7 + j, t.y, i) * 0.3));
      c.closePath();
      c.fillStyle = css(shade(color, style === 'ice' ? 0.42 : 0.1));
      c.fill();
      c.strokeStyle = edge;
      c.lineWidth = 1.4;
      c.stroke();
      line(c, css(shade(color, style === 'ice' ? 0.8 : 0.34)), 2, px - size * 0.5, py - size * 0.2, px - size * 0.05, py - size * 0.48, px + size * 0.4, py - size * 0.3);
    }
  }
}
