// Wild spawns (Mechanics.md "Spawning", Monster-List.md "Spawn chances", Flags X18 for levels).
import type { Content } from '../data/schema.ts';
import { BALANCE } from './balance.ts';
import type { Rng } from './rng.ts';

export interface Spawn {
  species: string;
  level: number;
  big: boolean;
}

/**
 * The grass around Avatar's arena in Ansonville (designer, Round 71): any first form from any biome
 * can appear there, each with the same chance.
 */
export const MIXED_POOL = 'ansonville';

/**
 * The biome's spawn table: species and weight. Weights are shared out fairly (they needn't total 100).
 * Cyborgs never appear on their own (designer, Round 100): they only drop out of the tubes (tubeTable).
 */
export function spawnTable(content: Content, biome: string): { item: string; weight: number }[] {
  if (biome === MIXED_POOL) {
    return content.monsters
      .filter((m) => m.kind === 'monster' && m.spawnWeight !== null && !m.cyborgOf)
      .map((m) => ({ item: m.id, weight: Math.min(1, m.spawnWeight! / BALANCE.MIXED_RARE_WEIGHT) }));
  }
  return content.monsters
    .filter((m) => m.kind === 'monster' && m.biome === biome && m.spawnWeight !== null && !m.cyborgOf)
    .map((m) => ({ item: m.id, weight: m.spawnWeight! }));
}

/**
 * The cyborg tubes (designer, Round 100): what drops out of them. Everything that lives in the Factory
 * (the biome that makes cyborgs): every cyborg first form, and the Metal Dragon Egg, with their weights.
 */
export function tubeTable(content: Content): { item: string; weight: number }[] {
  const factory = content.biomes.find((b) => b.cyborgs)?.id;
  return content.monsters
    .filter((m) => m.kind === 'monster' && m.biome === factory && m.spawnWeight !== null)
    .map((m) => ({ item: m.id, weight: m.spawnWeight! }));
}

/** Does anything appear on its own here? Not in the Factory (Round 100): everything there comes out of the tubes. */
export function hasNaturalSpawns(content: Content, biome: string): boolean {
  if (content.biomes.find((b) => b.id === biome)?.cyborgs) return false;
  return spawnTable(content, biome).length > 0;
}

/** Wild level: around the team's average level (±2), at least 2. With no team: 2–4. */
export function wildLevel(teamLevels: readonly number[], levelCap: number, rng: Rng): number {
  if (teamLevels.length === 0) return rng.int(BALANCE.FIRST_CATCH_LEVEL.min, BALANCE.FIRST_CATCH_LEVEL.max);
  const avg = Math.round(teamLevels.reduce((a, b) => a + b, 0) / teamLevels.length);
  const level = avg + rng.int(-BALANCE.WILD_LEVEL_SPREAD, BALANCE.WILD_LEVEL_SPREAD);
  return Math.min(levelCap, Math.max(BALANCE.WILD_MIN_LEVEL, level));
}

/** Pick a monster by weight, then roll Big (after the pick, as the docs say), then its level. */
export function rollSpawn(content: Content, biome: string, teamLevels: readonly number[], rng: Rng): Spawn {
  return rollFrom(content, spawnTable(content, biome), biome, teamLevels, rng);
}

/** What drops out of a cyborg tube (Round 100). */
export function rollTubeSpawn(content: Content, teamLevels: readonly number[], rng: Rng): Spawn {
  return rollFrom(content, tubeTable(content), 'tubes', teamLevels, rng);
}

function rollFrom(content: Content, table: { item: string; weight: number }[], biome: string, teamLevels: readonly number[], rng: Rng): Spawn {
  if (table.length === 0) throw new Error(`No wild monsters in biome "${biome}"`);
  const pick = rng.weighted(table);
  const big = rng.chance(content.rules.big.chance);
  return { species: pick, level: wildLevel(teamLevels, content.rules.levelCap, rng), big };
}
