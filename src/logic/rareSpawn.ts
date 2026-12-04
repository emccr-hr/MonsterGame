// Rare spawn alerts (designer, Round 96): when a dragon egg (about 1 in 100) appears on the map, a
// big banner at the top of the screen says what it is and where. Big Monsters aren't announced.
// Plain rules, no Phaser (ADR 0002).
import type { Content } from '../data/schema.ts';
import { species } from './monster.ts';
import type { Spawn } from './spawning.ts';

export interface Tile {
  x: number;
  y: number;
}

/**
 * A dragon egg (Round 94): the first form of an extra family (the dragons), about 1 in 100 where it
 * lives, and the cyborg eggs made from them.
 */
export function isVeryRare(content: Content, speciesId: string): boolean {
  const s = species(content, speciesId);
  return s.extra === true && s.spawnWeight !== null;
}

/** A spawn worth announcing: a very rare species (the dragon eggs). Big Monsters don't count (Round 96). */
export function isRareSpawn(content: Content, spawn: Spawn): boolean {
  return isVeryRare(content, spawn.species);
}

/** Closer than this many tiles (steps), the banner says "right next to you". */
export const NEAR_TILES = 4;

/** Which way to walk from `from` to `to`, in kid words: "up and to the left of you". */
export function directionWords(from: Tile, to: Tile): string {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) + Math.abs(dy) < NEAR_TILES) return 'right next to you';
  // A direction counts when it's at least half as far as the other one, so mostly-sideways is just "left".
  const vertical = Math.abs(dy) * 2 >= Math.abs(dx) && dy !== 0 ? (dy < 0 ? 'up' : 'down') : '';
  const sideways = Math.abs(dx) * 2 >= Math.abs(dy) && dx !== 0 ? (dx < 0 ? 'to the left' : 'to the right') : '';
  if (vertical && sideways) return `${vertical} and ${sideways} of you`;
  if (vertical) return `${vertical} from you`;
  return `${sideways} of you`;
}

/** The two banner lines: "A RARE ICE DRAGON EGG APPEARED!" and "In the Snowy, up and to the left of you!". */
export function rareSpawnBanner(content: Content, spawn: Spawn, place: string, from: Tile, at: Tile): { title: string; where: string } {
  const name = species(content, spawn.species).name.toUpperCase();
  const words = [spawn.big ? 'BIG' : '', isVeryRare(content, spawn.species) ? 'RARE' : ''].filter(Boolean).join(' ');
  return { title: `A ${words} ${name} APPEARED!`, where: `In ${place}, ${directionWords(from, at)}!` };
}
