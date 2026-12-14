// Zod schemas for every content file in src/data/ (ADR 0003). Adding a monster, move or item is a
// data change only: the game reads these files, and `npm run validate:data` checks them.
// Cross-file checks (a monster's moves exist, evolutions point both ways, ...) live in validate.ts.
import { z } from 'zod';

const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'ids are lowercase-with-dashes');
const fraction = z.number().min(0).max(1);

/** "metal" is the Factory's (Round 92): Metal Claw and the Factory biome. */
export const ELEMENTS = ['fire', 'water', 'earth', 'ice', 'nature', 'metal'] as const;
export const element = z.enum(ELEMENTS);

/** Power as written in the design docs. The numbers behind each tier are in rules.json (powerTiers). */
export const POWER_TIERS = ['none', 'low', 'low-medium', 'medium', 'medium-high', 'high'] as const;
export const powerTier = z.enum(POWER_TIERS);

export const STATUSES = ['burned', 'frozen'] as const;

// ---- Moves ----------------------------------------------------------------------------------
export const moveEffect = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('alwaysHits') }),
  z.object({ kind: z.literal('burn'), turns: z.number().int().min(1) }),
  z.object({ kind: z.literal('freeze'), chance: fraction }),
  /** Underground for 1 turn (can't be hit), attacks the next turn. */
  z.object({ kind: z.literal('dig') }),
  z.object({ kind: z.literal('attackBoost'), amount: z.number().positive(), maxStacks: z.number().int().min(1) }),
  /** Heal the user by a fraction of the damage dealt (Eat). */
  z.object({ kind: z.literal('drain'), fraction }),
  /** The target's next attack does this much less damage. */
  z.object({ kind: z.literal('weakenNextAttack'), amount: fraction }),
  z.object({ kind: z.literal('healSelf'), fraction }),
  z.object({ kind: z.literal('skipNextTurn') }),
  /** Heal the user's other team monsters (Protect the Queen). */
  z.object({ kind: z.literal('healTeam'), fraction }),
  /** Shell (Round 86): the next attack on the user does nothing at all: no damage, no Burned, no weakening. */
  z.object({ kind: z.literal('shell') }),
]);

export const move = z.object({
  id,
  name: z.string().min(1),
  element: element.nullable(),
  power: powerTier,
  description: z.string().min(1),
  effects: z.array(moveEffect),
});

// ---- Abilities ------------------------------------------------------------------------------
export const abilityEffect = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('ignoreElement'), element, chance: fraction }),
  z.object({ kind: z.literal('immuneToMove'), move: id }),
  z.object({ kind: z.literal('opponentSkipChance'), chance: fraction }),
  z.object({ kind: z.literal('untargetableByTrait'), trait: id }),
  z.object({ kind: z.literal('immuneToStatus'), status: z.enum(STATUSES) }),
  z.object({ kind: z.literal('alwaysFirst') }),
  z.object({ kind: z.literal('damageReduction'), fraction }),
  z.object({ kind: z.literal('evadeChance'), chance: fraction }),
  z.object({ kind: z.literal('drainMultiplier'), multiplier: z.number().positive() }),
  z.object({ kind: z.literal('regenPerTurn'), fraction }),
  /** Deep Freeze (Round 68): added to the freeze chance of this monster's freezing moves. */
  z.object({ kind: z.literal('freezeChanceBonus'), bonus: fraction }),
  /** Grave Power (Round 99): hits perAlly harder for each knocked-out monster on its own team. */
  z.object({ kind: z.literal('fallenAllyBoost'), perAlly: z.number().positive() }),
]);

export const ability = z.object({
  id,
  name: z.string().min(1),
  description: z.string().min(1),
  effect: abilityEffect,
});

// ---- Monsters -------------------------------------------------------------------------------
export const baseStats = z.object({
  hp: z.number().int().positive(),
  attack: z.number().int().positive(),
  defense: z.number().int().positive(),
  speed: z.number().int().positive(),
});

/** A color as "#rrggbb". */
export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'colors are "#rrggbb"');

/**
 * Placeholder markings drawn in the accent color (src/ui/monsterArt.ts). "patch" is one big spot on
 * the body and one over the upper-left of the face; "tux" is a penguin front; "segments" splits the
 * body into bands of `body` plus the `extra` colors.
 */
export const MARKINGS = ['none', 'spots', 'stripes', 'belly', 'mask', 'patch', 'tux', 'crown', 'segments'] as const;

/** Each monster's own placeholder look (Art-Direction.md "Interim sprite style"). */
export const monsterArt = z
  .object({
    body: hexColor,
    accent: hexColor,
    markings: z.enum(MARKINGS),
    /** More body colors, only for "segments". */
    extra: z.array(hexColor).min(1).max(6).optional(),
  })
  .refine((a) => (a.markings === 'segments') === (a.extra !== undefined), {
    message: '"extra" colors go with "segments" markings, and only with them',
  });

export const monster = z.object({
  id,
  name: z.string().min(1),
  /** "boss" is Avatar: 5 moves, no ability, can't be caught. */
  kind: z.enum(['monster', 'boss']),
  /** Home biome. Null only for the boss. */
  biome: id.nullable(),
  /** Spawn weight in its biome (bigger = more common). Null for evolve-only forms and the boss. */
  spawnWeight: z.number().positive().nullable(),
  /** Size words from the docs, e.g. "Medium (2x Dumble)". */
  sizeLabel: z.string().min(1),
  /** Size relative to Dumble (Dumble = 1). Drives sprite size. */
  scale: z.number().positive(),
  /** One short line for placeholder art and the Monster Book. */
  look: z.string().min(1),
  /** Placeholder colors and markings, so every monster looks different. */
  art: monsterArt,
  /** Tags other rules can check, e.g. "red-ant" for Colony Bond. */
  traits: z.array(id),
  ability: id.nullable(),
  moves: z.array(id).min(1).max(5),
  evolvesTo: z.object({ monster: id, level: z.number().int().min(1).max(100) }).nullable(),
  evolvesFrom: id.nullable(),
  catchable: z.boolean(),
  baseStats,
  /**
   * Cyborgs (Round 92): the monster this cyborg was made from. Never written in monsters.json:
   * validateContent makes a cyborg of every monster for the biome with `cyborgs` (src/data/cyborgs.ts).
   */
  cyborgOf: id.optional(),
  /** Extra monsters (the dragons, Round 94): a bonus to find, not needed for the Avatar gate. */
  extra: z.boolean().optional(),
  /** Can be ridden even when not Big (Round 97: the grown dragons). Cyborgs copy it. */
  rideable: z.boolean().optional(),
});

/** Monsters you must catch to open Avatar's arena (Round 52): wild first forms, but not cyborgs (Round 92) or extras like dragons (Round 94). */
export const countsForGate = (m: { kind: string; spawnWeight: number | null; cyborgOf?: string; extra?: boolean }): boolean =>
  m.kind === 'monster' && m.spawnWeight !== null && !m.cyborgOf && !m.extra;

// ---- World, items, rules, guide -------------------------------------------------------------
export const biome = z.object({
  id,
  name: z.string().min(1),
  element,
  look: z.string().min(1),
  /** The Factory (Round 92): a cyborg of every monster lives here, with its weakest move swapped for this one. */
  cyborgs: z.object({ move: id, catchGems: z.number().int().nonnegative().default(0) }).optional(),
});

export const itemEffect = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('catch') }),
  z.object({ kind: z.literal('heal'), hp: z.number().int().positive() }),
  /** Bring back a knocked-out monster with this fraction of its HP. */
  z.object({ kind: z.literal('revive'), fraction }),
  /** Opens one locked biome. */
  z.object({ kind: z.literal('mapPart') }),
  z.object({ kind: z.literal('teleportPin'), maxPlaced: z.number().int().positive(), minLevel: z.number().int().min(1) }),
  /** Traps (designer, Round 102): set one on grass with bait; after readyMs a monster is in it. Sold at the trading post. */
  z.object({ kind: z.literal('trap'), maxPlaced: z.number().int().positive(), readyMs: z.number().int().positive() }),
  /** Bait for a trap (Round 102): adds to the Big chance, and makes the trap quicker by this fraction. */
  z.object({ kind: z.literal('bait'), bigBonus: fraction, quicker: fraction }),
]);

export const item = z.object({
  id,
  name: z.string().min(1),
  price: z.number().int().nonnegative(),
  description: z.string().min(1),
  effect: itemEffect,
});

const range = z.object({ min: z.number().int().nonnegative(), max: z.number().int().nonnegative() });

/** Game-wide numbers from the design docs. Proposals marked in Balance.md are ours to tune. */
export const rules = z.object({
  start: z.object({ cages: z.number().int().nonnegative(), gems: z.number().int().nonnegative() }),
  levelCap: z.number().int().positive(),
  teamSize: z.number().int().positive(),
  gemsPerWin: z.object({ wild: range, trainer: z.number().int().nonnegative() }),
  big: z.object({ chance: fraction, statBoost: z.number().nonnegative(), scale: z.number().positive(), catchMultiplier: fraction }),
  catch: z.object({ base: fraction, missingHpBonus: fraction, cap: fraction, maxFailedThrows: z.number().int().positive() }),
  bossMovePowerBonus: z.number().nonnegative(),
  powerTiers: z.record(powerTier, z.number().nonnegative()),
  /** Riding a starred Big monster (Round 88): how many times faster than walking; Big monsters from this biome can swim. */
  ride: z.object({ speed: z.number().min(1), swimBiome: id }),
  /** Ansonville's monster pen (Round 89): how many fit, and XP per real minute = xpPerMinutePerLevel × the monster's level. */
  pen: z.object({ size: z.number().int().positive(), xpPerMinutePerLevel: z.number().nonnegative() }),
  /** A school in every biome town but the Factory (Round 98): pay `price` gems to become that biome's master; its monsters hit `masterBoost` harder. */
  school: z.object({ price: z.number().int().nonnegative(), masterBoost: z.number().nonnegative() }),
  /** Dodge (designer, Round 103): a Big monster dodges this often (others always); how often a wild monster dodges instead of attacking. */
  dodge: z.object({ bigChance: fraction, enemyChance: fraction }),
});

export const guideTip = z.object({ id, screen: z.string().min(1), text: z.string().min(1).max(140) });

/** Game-state checks the guide can use (src/logic/guide.ts says what each one means). */
export const GUIDE_CONDITIONS = [
  'always',
  'noMonster',
  'hasMonster',
  'teamTired',
  'teamHurt',
  'lowOnCages',
  'canBuyMapPart',
  'needGemsForMapPart',
  'allBiomesOpen',
  'readyToEvolve',
  'teamFull',
  'canTeleport',
  'arenaOpen',
  'avatarBeaten',
] as const;
export const guideCondition = z.enum(GUIDE_CONDITIONS);

/**
 * A question Papai answers (ADR 0008). `covers` lists what it explains: `scene:<SceneKey>`,
 * `key:<KEY>`, `item:<itemId>` or `rule:<name>`; a unit test checks every screen, key and item is covered.
 */
export const guideTopic = z.object({
  id,
  question: z.string().min(1).max(60),
  answer: z.string().min(1).max(260),
  covers: z.array(z.string().regex(/^(scene|key|item|rule):[A-Za-z0-9-]+$/)).min(1),
  /** Hidden until this holds (e.g. teleporting from level 50). */
  unlock: guideCondition.optional(),
});

/** "What should I do next?": the first goal whose `when` holds is Papai's answer. */
export const guideGoal = z.object({ id, when: guideCondition, text: z.string().min(1).max(160) });

export const guide = z.object({ tips: z.array(guideTip), topics: z.array(guideTopic), goals: z.array(guideGoal).min(1) });

// ---- Ending (M6b): the words after beating Avatar and the credits (src/data/ending.json). ----
export const ending = z.object({
  /** Lines shown one at a time after Avatar is beaten. */
  story: z.array(z.string().min(1).max(120)).min(1),
  /** Credits: a role and the names under it. */
  credits: z.array(z.object({ role: z.string().min(1).max(40), names: z.array(z.string().min(1).max(60)).min(1) })).min(1),
  /** The last screen: the game keeps going (designer, Round 63). */
  after: z.string().min(1).max(160),
});
export type Ending = z.infer<typeof ending>;

// ---- Files ----------------------------------------------------------------------------------
export const contentFiles = {
  monsters: z.array(monster),
  moves: z.array(move),
  abilities: z.array(ability),
  biomes: z.array(biome),
  items: z.array(item),
  rules,
  guide,
} as const;

export type Element = z.infer<typeof element>;
export type PowerTier = z.infer<typeof powerTier>;
export type Move = z.infer<typeof move>;
export type MoveEffect = z.infer<typeof moveEffect>;
export type Ability = z.infer<typeof ability>;
export type AbilityEffect = z.infer<typeof abilityEffect>;
export type Monster = z.infer<typeof monster>;
export type MonsterArt = z.infer<typeof monsterArt>;
export type Markings = MonsterArt['markings'];
export type BaseStats = z.infer<typeof baseStats>;
export type Biome = z.infer<typeof biome>;
export type Item = z.infer<typeof item>;
export type Rules = z.infer<typeof rules>;
export type Guide = z.infer<typeof guide>;
export type GuideTopic = z.infer<typeof guideTopic>;
export type GuideCondition = z.infer<typeof guideCondition>;

export interface Content {
  monsters: Monster[];
  moves: Move[];
  abilities: Ability[];
  biomes: Biome[];
  items: Item[];
  rules: Rules;
  guide: Guide;
}

// ---- Audio (M8): original music and sound effects, written as notes and played by a small synth.
// Notes are space-separated tokens, one per step: "C5", "F#4", "Bb3", "-" (rest) or "_" (hold).
// src/logic/music.ts reads them; tests/unit/logic/music.test.ts checks every song parses and loops.
export const WAVES = ['sine', 'square', 'triangle', 'sawtooth'] as const;
const wave = z.enum(WAVES);

export const song = z.object({
  /** Beats per minute; each step is an eighth note. */
  tempo: z.number().int().min(40).max(240),
  melodyWave: wave,
  melodyGain: fraction,
  melody: z.string().min(1),
  bassWave: wave,
  bassGain: fraction,
  bass: z.string().min(1),
});

export const soundEffect = z.object({
  /** Seconds per step. */
  step: z.number().positive().max(0.5),
  wave,
  gain: fraction,
  notes: z.string().min(1),
});

/** audio.json: songs by area id ("ansonville", a biome id, "battle") and sound effects by id. */
export const audioFile = z.object({
  songs: z.record(id, song),
  sfx: z.record(id, soundEffect),
});

export type Song = z.infer<typeof song>;
export type SoundEffect = z.infer<typeof soundEffect>;
export type AudioData = z.infer<typeof audioFile>;
