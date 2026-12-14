// Cyborg tubes (designer, Round 100): tubes run from the Factory's corner of Ansonville to every grass
// patch in town, one tube per patch, and the Factory map has a tube over each of its patches too.
// Now and then a cyborg slides down a tube and drops into that patch; cyborgs never appear on their
// own any more (spawning.ts). Plain rules and shapes, no Phaser (ADR 0002).
import type { Tile } from './wildWalkers.ts';

/** A point in tile units (x 3.5 is the middle of column 3). */
export interface Point {
  x: number;
  y: number;
}

export interface Tube {
  /** The tube's path, from where it starts to its nozzle, in tile units. */
  path: Point[];
  /** The grass tile under the nozzle, where cyborgs drop. */
  drop: Tile;
}

/** Proposed numbers (ours, Round 100); tune after play-testing. */
export const TUBES = {
  /** Ansonville: a drop every this many ms (random between min and max), while fewer than maxOut are out. */
  town: { dropMs: { min: 15000, max: 30000 }, maxOut: 2 },
  /** The Factory map: everything comes out of the tubes, so they drop often until the map is full. */
  factory: { dropMs: { min: 3000, max: 6000 } },
  /** How long a cyborg takes to slide down the tube before it drops (ms). */
  slideMs: 1400,
} as const;

/** Every patch of grass (connected "," tiles) on a map, each a list of tiles. */
export function grassPatches(rows: readonly string[]): Tile[][] {
  const seen = new Set<string>();
  const patches: Tile[][] = [];
  const key = (x: number, y: number) => `${x},${y}`;
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch !== ',' || seen.has(key(x, y))) return;
      const patch: Tile[] = [];
      const todo: Tile[] = [{ x, y }];
      seen.add(key(x, y));
      while (todo.length) {
        const t = todo.pop()!;
        patch.push(t);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const nx = t.x + dx;
          const ny = t.y + dy;
          if (rows[ny]?.[nx] === ',' && !seen.has(key(nx, ny))) {
            seen.add(key(nx, ny));
            todo.push({ x: nx, y: ny });
          }
        }
      }
      patches.push(patch);
    });
  });
  return patches;
}

/**
 * The Factory map's tubes: one hanging down over the top middle of each grass patch, from a pipe
 * along the ceiling of that part of the map.
 */
export function tubesOverPatches(rows: readonly string[]): Tube[] {
  return grassPatches(rows).map((patch) => {
    const top = Math.min(...patch.map((t) => t.y));
    const row = patch.filter((t) => t.y === top).sort((a, b) => a.x - b.x);
    const drop = row[Math.floor((row.length - 1) / 2)]!;
    return {
      drop,
      path: [
        { x: drop.x - 0.6, y: top - 1.4 },
        { x: drop.x + 0.5, y: top - 1.4 },
        { x: drop.x + 0.5, y: top - 0.25 },
      ],
    };
  });
}

/** The patch a tile belongs to (the tube's patch). */
export function patchOf(rows: readonly string[], tile: Tile): Tile[] | undefined {
  return grassPatches(rows).find((p) => p.some((t) => t.x === tile.x && t.y === tile.y));
}
