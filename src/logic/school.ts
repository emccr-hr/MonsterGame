// Schools and biome masters (designer, Round 98): every biome town except the Factory's has a school.
// Pay rules.school.price Magic Gems there to become that biome's master: your monsters from that biome
// hit rules.school.masterBoost (20%) harder in battle. Plain rules, no Phaser (ADR 0002).
import type { Content } from '../data/schema.ts';
import { fail, ok, type GameState, type Result } from './game.ts';
import { species } from './monster.ts';

/** Every biome but the Factory (the one that makes cyborgs) has a school. */
export function hasSchool(content: Content, biomeId: string): boolean {
  const b = content.biomes.find((x) => x.id === biomeId);
  return !!b && !b.cyborgs;
}

const biomeName = (content: Content, biomeId: string): string => content.biomes.find((b) => b.id === biomeId)?.name ?? biomeId;

/** Pay at the school to become this biome's master. */
export function becomeMaster(content: Content, state: GameState, biomeId: string): Result<GameState> {
  if (!hasSchool(content, biomeId)) return fail('There is no school here.');
  const name = biomeName(content, biomeId);
  if (state.masters.includes(biomeId)) return fail(`You are already the ${name} Master!`);
  const price = content.rules.school.price;
  if (state.gems < price) return fail(`You need ${price} Magic Gems to become the ${name} Master. You have ${state.gems}.`);
  return ok({ ...state, gems: state.gems - price, masters: [...state.masters, biomeId] });
}

/** Damage multiplier for a monster: 1 + masterBoost when you are master of its biome, else 1. */
export function masterBoost(content: Content, masters: readonly string[], speciesId: string): number {
  const home = species(content, speciesId).biome;
  return home && masters.includes(home) ? 1 + content.rules.school.masterBoost : 1;
}

/** What the school says when you walk up to it. */
export function schoolText(content: Content, state: GameState, biomeId: string): string {
  const name = biomeName(content, biomeId);
  const boost = Math.round(content.rules.school.masterBoost * 100);
  if (state.masters.includes(biomeId)) return `${name} School: you are the ${name} Master! Your ${name} monsters hit ${boost}% harder.`;
  return `${name} School: pay ${content.rules.school.price} Magic Gems to become the ${name} Master! Your ${name} monsters hit ${boost}% harder. Press Space to pay.`;
}
