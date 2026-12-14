// Traps and bait (designer, Round 102): buy a Trap (10 gems) and bait at a village's trading post.
// Set the trap on grass with one bait; come back later and a monster from that place is in it.
// Better bait makes a Big monster more likely and the trap quicker:
//   Berry 1 gem (nothing extra), Cockroach 5 (+5% Big), Steak 20 (+20% Big, 30% quicker),
//   Buffet 50 (+50% Big, 50% quicker). Plain rules, no Phaser (ADR 0002).
import type { Content, Item } from '../data/schema.ts';
import { addCaught, fail, ok, type GameState, type PlacedTrap, type Result } from './game.ts';
import { species } from './monster.ts';
import type { Rng } from './rng.ts';
import { spawnTable, wildLevel } from './spawning.ts';

type TrapItem = Item & { effect: Extract<Item['effect'], { kind: 'trap' }> };
type BaitItem = Item & { effect: Extract<Item['effect'], { kind: 'bait' }> };

export function trapItem(content: Content): TrapItem {
  const it = content.items.find((i) => i.effect.kind === 'trap');
  if (!it) throw new Error('No trap in items.json');
  return it as TrapItem;
}

/** Every bait, cheapest first. */
export function baits(content: Content): BaitItem[] {
  return (content.items.filter((i) => i.effect.kind === 'bait') as BaitItem[]).sort((a, b) => a.price - b.price);
}

/** The baits you have, cheapest first. */
export function baitsInBag(content: Content, state: GameState): { item: BaitItem; count: number }[] {
  return baits(content)
    .map((item) => ({ item, count: state.bag[item.id] ?? 0 }))
    .filter((b) => b.count > 0);
}

/** How long a trap with this bait takes (ms). */
export function trapWaitMs(content: Content, baitId: string): number {
  const bait = baits(content).find((b) => b.id === baitId);
  return Math.round(trapItem(content).effect.readyMs * (1 - (bait?.effect.quicker ?? 0)));
}

/** The chance a trapped monster is Big with this bait. */
export function trapBigChance(content: Content, baitId: string): number {
  const bait = baits(content).find((b) => b.id === baitId);
  return Math.min(1, content.rules.big.chance + (bait?.effect.bigBonus ?? 0));
}

export const trapAt = (state: GameState, area: string, x: number, y: number): PlacedTrap | undefined =>
  state.traps.find((t) => t.area === area && t.x === x && t.y === y);

/**
 * Sets a trap here with this bait. `onGrass` says the tile is grass where monsters live (the scene
 * knows the map). Uses one trap and one bait from the bag.
 */
export function setTrap(content: Content, state: GameState, area: string, x: number, y: number, baitId: string, onGrass: boolean, now: number): Result<GameState> {
  const trap = trapItem(content);
  if (!onGrass) return fail('Traps go on grass where wild monsters live.');
  if ((state.bag[trap.id] ?? 0) < 1) return fail('You need a Trap. Buy one at a trading post in a village.');
  if ((state.bag[baitId] ?? 0) < 1) return fail('You need bait for the trap. Buy some at a trading post.');
  if (trapAt(state, area, x, y)) return fail('There is already a trap here.');
  if (state.traps.length >= trap.effect.maxPlaced) return fail(`You can only set ${trap.effect.maxPlaced} traps at once. Check on the ones you set!`);
  const id = Math.max(0, ...state.traps.map((t) => t.id)) + 1;
  const bag = { ...state.bag, [trap.id]: state.bag[trap.id]! - 1, [baitId]: state.bag[baitId]! - 1 };
  return ok({ ...state, bag, traps: [...state.traps, { id, area, x, y, bait: baitId, readyAt: now + trapWaitMs(content, baitId) }] });
}

/** Is something in the trap yet? And how long until it is (ms). */
export function trapStatus(trap: PlacedTrap, now: number): { ready: boolean; msLeft: number } {
  const msLeft = Math.max(0, trap.readyAt - now);
  return { ready: msLeft === 0, msLeft };
}

/** "about 2 minutes", "less than a minute". */
export function timeLeftWords(ms: number): string {
  const min = Math.ceil(ms / 60000);
  return ms < 60000 ? 'less than a minute' : `about ${min} minute${min === 1 ? '' : 's'}`;
}

/**
 * Opens a ready trap: a monster from this place (`pool`: the biome, or Ansonville's mix) was caught
 * in it and joins you (team if there's room, else the backpack). The trap is used up.
 */
export function collectTrap(
  content: Content,
  state: GameState,
  trapId: number,
  pool: string,
  now: number,
  rng: Rng,
): Result<GameState> & { monster?: string; big?: boolean } {
  const trap = state.traps.find((t) => t.id === trapId);
  if (!trap) return fail('There is no trap here.');
  const { ready, msLeft } = trapStatus(trap, now);
  if (!ready) return fail(`Your trap is waiting. Come back in ${timeLeftWords(msLeft)}.`);
  const table = spawnTable(content, pool);
  if (table.length === 0) return fail('Nothing lives here to catch.');
  const pick = rng.weighted(table);
  const big = rng.chance(trapBigChance(content, trap.bait));
  const level = wildLevel(
    state.team.map((m) => m.level),
    content.rules.levelCap,
    rng,
  );
  const fresh = species(content, pick);
  const added = addCaught(content, { ...state, traps: state.traps.filter((t) => t.id !== trapId) }, { species: fresh.id, level, big, hp: 9999, burned: 0 });
  return { ...ok(added.state), monster: pick, big };
}
