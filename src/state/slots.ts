// Three saved games side by side (Round 108). Slot 1 keeps the old single-save key, so games saved
// before this carry on. Beside each save is a little info: its name, a lasting id, when it was played.
import { SAVE_KEY } from '../config';
import { deserialize } from '../logic/save';

export const SLOTS = [1, 2, 3] as const;
export const NAME_LENGTH = 14;

export interface SlotInfo {
  /** Stays with the game for good; its copy in the saves folder is found by it. */
  id: string;
  name: string;
  /** When it was last saved (ms), or 0 if nobody knows. */
  played: number;
}

export interface SavedGame extends SlotInfo {
  slot: number;
  text: string;
  /** Null when the save can't be read. */
  summary: { monsters: number; gems: number } | null;
}

let active = 1;
/** The slot the game in play saves to. */
export const activeSlot = (): number => active;
export function useSlot(slot: number): void {
  active = slot;
}

export function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null; // Private mode or storage blocked.
  }
}

const saveKey = (slot: number) => (slot === 1 ? SAVE_KEY : `${SAVE_KEY}.${slot}`);
const infoKey = (slot: number) => `${saveKey(slot)}.info`;
const newId = () => Array.from({ length: 8 }, () => Math.floor(Math.random() * 36).toString(36)).join('');

function read(key: string): string | null {
  try {
    return storage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(key: string, text: string): void {
  try {
    storage()?.setItem(key, text);
  } catch {
    // Storage full or blocked: the game keeps going without a save.
  }
}

/** Letters, numbers, spaces and a few marks, so a name also works as a file name. */
export const cleanName = (name: string): string =>
  name.replace(/[^\p{L}\p{N} '_-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, NAME_LENGTH).trim();

function info(slot: number): SlotInfo {
  try {
    const i = JSON.parse(read(infoKey(slot)) ?? '') as Partial<SlotInfo>;
    if (typeof i.id === 'string' && typeof i.name === 'string' && typeof i.played === 'number') return { id: i.id, name: i.name, played: i.played };
  } catch {
    // None yet: a game from before Round 108.
  }
  const fresh = { id: newId(), name: `Game ${slot}`, played: 0 };
  write(infoKey(slot), JSON.stringify(fresh));
  return fresh;
}

export function summarize(text: string): SavedGame['summary'] {
  const result = deserialize(text);
  if (!result.ok) return null;
  const { team, backpack, pen, gems } = result.state;
  return { monsters: team.length + backpack.length + pen.length, gems };
}

export const slotText = (slot: number): string | null => read(saveKey(slot));

/** Every saved game, by slot. */
export function savedGames(): SavedGame[] {
  return SLOTS.flatMap((slot) => {
    const text = slotText(slot);
    return text === null ? [] : [{ slot, text, summary: summarize(text), ...info(slot) }];
  });
}

export function emptySlot(): number | null {
  return SLOTS.find((slot) => slotText(slot) === null) ?? null;
}

/** Makes a slot ready for another game: from now on saves go there, under a new id and name. */
export function claimSlot(slot: number, from: { id?: string; name?: string } = {}): void {
  active = slot;
  write(infoKey(slot), JSON.stringify({ id: from.id ?? newId(), name: from.name ?? `Game ${slot}`, played: 0 }));
}

/** Writes a save to the slot in play. Returns its info, for the copy in the saves folder. */
export function writeActive(text: string): SlotInfo {
  const now = { ...info(active), played: Date.now() };
  write(saveKey(active), text);
  write(infoKey(active), JSON.stringify(now));
  return now;
}

/** Renames a saved game. An empty name changes nothing. */
export function renameSlot(slot: number, name: string): void {
  const clean = cleanName(name);
  if (clean) write(infoKey(slot), JSON.stringify({ ...info(slot), name: clean }));
}
