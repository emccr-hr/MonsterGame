// Villagers (designer, Round 102): people walk around every village, carrying logs, posts and water;
// one carries a toy foam-dart blaster (the designer's shotgun, changed to a nerf gun by the owner, Round 104).
// They stroll along the village's two open rows and cross between them where no building is in the
// way. They don't block you and you can't talk to them. Plain rules, no Phaser (ADR 0002).
import type { Point } from './tubes.ts';

export const VILLAGERS = {
  /** Who walks around: one of each (designer: logs, posts, water, and a shotgun the owner changed to a nerf gun). */
  kinds: ['villager-logs', 'villager-posts', 'villager-water', 'villager-nerf'],
  /** The village rows they walk along (above and below the buildings), and the row they cross. */
  lanes: [3, 5],
  crossRow: 4,
  /** Tiles a second (the player walks about 6). */
  speed: 1.6,
  /** How long they stop between walks (ms). */
  pauseMs: [700, 2600] as const,
} as const;

/**
 * Where a villager may stop: open tiles on the lanes whose column can also be crossed (the building
 * row is open there). `open(x, y)` says a tile is walkable ground or path.
 */
export function villagerStops(width: number, open: (x: number, y: number) => boolean): Point[] {
  const stops: Point[] = [];
  for (let x = 0; x < width; x++) {
    if (!open(x, VILLAGERS.crossRow)) continue;
    for (const y of VILLAGERS.lanes) if (open(x, y)) stops.push({ x, y });
  }
  return stops;
}

/** The corners of the walk from one stop to another: along the lane first, then across. */
export function villagerRoute(from: Point, to: Point): Point[] {
  if (from.y === to.y || from.x === to.x) return [from, to];
  return [from, { x: to.x, y: from.y }, to];
}
