// Outbreaks (designer, Round 101): sometimes a biome has an outbreak: a bunch of the same kind of
// monster, with a little hideout in a structure only that biome has (a hollow log, a shipwreck,
// old ruins, an igloo, a lava cave). They come out of the hideout and wander nearby.
// Plain rules, no Phaser (ADR 0002).
import type { Content } from '../data/schema.ts';
import { species as speciesOf } from './monster.ts';
import type { Rng } from './rng.ts';
import { wildLevel, type Spawn } from './spawning.ts';

/** Proposed numbers (ours, Round 101); tune after play-testing. */
export const OUTBREAK = {
  /** Chance that a biome has an outbreak when you walk in. */
  chance: 0.3,
  /** How many are out of the hideout at once. */
  out: 6,
  /** How many come out in all, each visit (then the outbreak is over). */
  total: 12,
  /** A new one comes out this long after one leaves (ms). */
  nextMs: 3000,
  /** How far from the hideout door they can be when they come out (steps). */
  radius: 5,
} as const;

/** Each biome's hideout (ours). The Factory has none: everything there comes out of the tubes (Round 100). */
export const HIDEOUTS: Readonly<Record<string, string>> = {
  forest: 'Hollow Log',
  beach: 'Shipwreck',
  desert: 'Old Ruins',
  snowy: 'Igloo',
  volcano: 'Lava Cave',
};

/** Monsters that can have an outbreak here: the biome's ordinary first forms (no dragons, no cyborgs). */
export function outbreakSpecies(content: Content, biome: string): string[] {
  return content.monsters
    .filter((m) => m.kind === 'monster' && m.biome === biome && m.spawnWeight !== null && !m.cyborgOf && !m.extra)
    .map((m) => m.id);
}

/** Walking into a biome: is there an outbreak, and of which monster? */
export function rollOutbreak(content: Content, biome: string, rng: Rng): string | null {
  if (!HIDEOUTS[biome]) return null;
  const options = outbreakSpecies(content, biome);
  if (options.length === 0 || !rng.chance(OUTBREAK.chance)) return null;
  return options[rng.int(0, options.length - 1)]!;
}

/** One outbreak monster: always the same kind; level and Big chance as usual. */
export function outbreakSpawn(content: Content, species: string, teamLevels: readonly number[], rng: Rng): Spawn {
  return { species, level: wildLevel(teamLevels, content.rules.levelCap, rng), big: rng.chance(content.rules.big.chance) };
}

/** "Bushtails", "Mr. Toothaches": how the banner says lots of them. */
export function plural(name: string): string {
  return /(s|x|ch|sh)$/i.test(name) ? `${name}es` : `${name}s`;
}

/** The two banner lines. */
export function outbreakBanner(content: Content, species: string, biome: string): { title: string; where: string } {
  const name = speciesOf(content, species).name;
  return { title: `OUTBREAK! LOTS OF ${plural(name).toUpperCase()}!`, where: `They're hiding in the ${HIDEOUTS[biome] ?? 'hideout'}!` };
}
