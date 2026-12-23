// Outlines around groups of tiles (Round 106), so grass, paths and ponds get soft, wobbly edges
// instead of square ones. Plain math, no Phaser or canvas, so it is unit-tested.
export interface Pt {
  x: number;
  y: number;
}

/** A steady pseudo-random number 0..1 for a spot, so a map always looks the same. */
export function spotRandom(x: number, y: number, salt = 0): number {
  let h = (Math.imul(x + 101, 374761393) + Math.imul(y + 57, 668265263) + Math.imul(salt + 13, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 0x100000000;
}

/**
 * Closed outlines (in tile corners) around every tile where `inside` is true, for tiles x0..x1-1, y0..y1-1.
 * Outer edges run clockwise and holes counterclockwise, so filling them all at once leaves holes open.
 */
export function outlines(inside: (x: number, y: number) => boolean, x0: number, y0: number, x1: number, y1: number): Pt[][] {
  const has = (x: number, y: number) => x >= x0 && x < x1 && y >= y0 && y < y1 && inside(x, y);
  const from = new Map<string, Pt[]>();
  const key = (p: Pt) => `${p.x},${p.y}`;
  const edge = (a: Pt, b: Pt) => {
    const list = from.get(key(a));
    if (list) list.push(b);
    else from.set(key(a), [b]);
  };
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      if (!has(x, y)) continue;
      if (!has(x, y - 1)) edge({ x, y }, { x: x + 1, y });
      if (!has(x + 1, y)) edge({ x: x + 1, y }, { x: x + 1, y: y + 1 });
      if (!has(x, y + 1)) edge({ x: x + 1, y: y + 1 }, { x, y: y + 1 });
      if (!has(x - 1, y)) edge({ x, y: y + 1 }, { x, y });
    }
  const loops: Pt[][] = [];
  for (const [start, list] of from) {
    while (list.length) {
      const [sx, sy] = start.split(',').map(Number) as [number, number];
      const loop: Pt[] = [{ x: sx, y: sy }];
      let prev: Pt = loop[0]!;
      let at = list.pop()!;
      while (at.x !== sx || at.y !== sy) {
        loop.push(at);
        const next = from.get(key(at))!;
        // Two tiles touching only at a corner: turn right, so each keeps its own outline.
        const right = { x: at.x - (at.y - prev.y), y: at.y + (at.x - prev.x) };
        const i = Math.max(0, next.findIndex((n) => n.x === right.x && n.y === right.y));
        prev = at;
        at = next.splice(i, 1)[0]!;
      }
      loops.push(loop);
    }
  }
  return loops;
}
