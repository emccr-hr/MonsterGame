// Cyborgs (designer, Round 92): the Factory "takes all of the monsters and makes them into cyborgs".
// Every monster (not Avatar) gets a cyborg twin that lives in the Factory: same ability, stats, size
// and evolving level, and its weakest move becomes Metal Claw ("same attacks, except one will be
// Metal Claw"). Made here from the other monsters, so monsters.json never lists them and a new
// monster gets its cyborg with no extra work (ADR 0003). Pure: validateContent calls it.
import type { Content, Monster, Rules } from './schema.ts';

export const CYBORG_PREFIX = 'cyborg-';

export const cyborgId = (id: string): string => `${CYBORG_PREFIX}${id}`;

/**
 * The moves with the weakest one swapped for `newMove`. Weakest = lowest power tier (rules.json); on
 * a tie the later move goes, so a monster keeps its first, signature moves. A monster that already
 * knows `newMove` keeps all its moves.
 */
export function swapWeakest(moves: readonly string[], newMove: string, powerOf: (move: string) => number): string[] {
  if (moves.includes(newMove) || moves.length === 0) return [...moves];
  let weakest = 0;
  moves.forEach((m, i) => {
    if (powerOf(m) <= powerOf(moves[weakest]!)) weakest = i;
  });
  return moves.map((m, i) => (i === weakest ? newMove : m));
}

/** One monster's cyborg, for the biome `biome`. */
export function makeCyborg(m: Monster, biome: string, newMove: string, powerOf: (move: string) => number): Monster {
  return {
    ...m,
    id: cyborgId(m.id),
    name: `Cyborg ${m.name}`,
    biome,
    look: `Half machine, with steel plates and a glowing red eye. ${m.look}`,
    traits: [...m.traits],
    moves: swapWeakest(m.moves, newMove, powerOf),
    evolvesTo: m.evolvesTo ? { ...m.evolvesTo, monster: cyborgId(m.evolvesTo.monster) } : null,
    evolvesFrom: m.evolvesFrom ? cyborgId(m.evolvesFrom) : null,
    art: { ...m.art, ...(m.art.extra ? { extra: [...m.art.extra] } : {}) },
    baseStats: { ...m.baseStats },
    cyborgOf: m.id,
  };
}

/** The content with a cyborg of every monster added for each biome that makes cyborgs (the Factory). */
export function withCyborgs(c: Content): Content {
  const factories = c.biomes.filter((b) => b.cyborgs);
  if (factories.length === 0) return c;
  const tiers: Rules['powerTiers'] = c.rules.powerTiers;
  const powerOf = (id: string): number => {
    const mv = c.moves.find((m) => m.id === id);
    return mv ? (tiers[mv.power] ?? 0) : 0;
  };
  const originals = c.monsters.filter((m) => m.kind === 'monster' && !m.cyborgOf);
  const made = factories.flatMap((b) => originals.map((m) => makeCyborg(m, b.id, b.cyborgs!.move, powerOf)));
  return { ...c, monsters: [...c.monsters, ...made] };
}

/** True for a cyborg (Round 92). */
export const isCyborg = (m: Pick<Monster, 'cyborgOf'>): boolean => m.cyborgOf !== undefined;
