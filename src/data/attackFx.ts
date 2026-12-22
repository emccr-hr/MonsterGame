// How every attack looks (owner, Round 105): attackFx.json has one recipe per move (how the attacker
// moves, what flies, what it looks like when it lands) and one wind-up per monster. The engine in
// src/ui/attackFx.ts plays them. Cyborgs use their original's wind-up, plus sparks. No Phaser here.
import { z } from 'zod';
import raw from './attackFx.json' with { type: 'json' };

export const MOTIONS = ['burrow', 'charge', 'dive', 'flap', 'flicker', 'float', 'flop', 'hide', 'hop', 'kick', 'lunge', 'melt', 'puff', 'recoil', 'roll', 'shake', 'slam', 'snap', 'sneak', 'spin', 'still', 'stomp', 'swing'] as const;
export const TRAVELS = ['none', 'beam', 'ground', 'lob', 'orbit', 'pillar', 'rain', 'rings', 'rise', 'shot', 'spiral', 'spray', 'storm', 'stream', 'triple', 'wave', 'whip', 'wind'] as const;
export const IMPACTS = ['none', 'blaze', 'burst', 'bury', 'clamp', 'claws', 'cloud', 'dim', 'drain', 'freeze', 'jaws', 'poke', 'pop', 'punch', 'shock', 'slash', 'spin', 'splash', 'squash', 'tangle'] as const;
export const WINDUPS = ['beat', 'crouch', 'flap', 'glow', 'hop', 'hover', 'inflate', 'rise', 'roar', 'rock', 'shiver', 'sidestep', 'snapback', 'squish', 'stretch', 'sway', 'twirl', 'wag'] as const;

const moveFx = z.object({
  /** How the attacker's body moves. */
  motion: z.enum(MOTIONS),
  /** What goes from the attacker to the other monster ("none": it hits with its body). */
  travel: z.enum(TRAVELS),
  /** The picture used: src/assets/sprites/fx/<prop>.svg. */
  prop: z.string().min(1),
  /** What it looks like when it lands. */
  impact: z.enum(IMPACTS),
});
const monsterFx = z.object({ windup: z.enum(WINDUPS), prop: z.string().min(1) });
export const attackFxFile = z.object({ moves: z.record(z.string(), moveFx), monsters: z.record(z.string(), monsterFx) });

export type MoveFx = z.infer<typeof moveFx>;
export type MonsterFx = z.infer<typeof monsterFx>;

export const attackFx = attackFxFile.parse(raw);

const PLAIN_MOVE: MoveFx = { motion: 'lunge', travel: 'none', prop: 'star', impact: 'burst' };
const PLAIN_MONSTER: MonsterFx = { windup: 'crouch', prop: 'star' };

/** A move's recipe; a brand-new move without one gets a plain lunge until it has its own. */
export const moveFxOf = (move: string): MoveFx => attackFx.moves[move] ?? PLAIN_MOVE;
export const monsterFxOf = (m: { id: string; cyborgOf?: string | null }): MonsterFx => attackFx.monsters[m.cyborgOf ?? m.id] ?? PLAIN_MONSTER;
