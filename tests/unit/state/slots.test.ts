import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SAVE_KEY } from '../../../src/config';
import { content } from '../../../src/data';
import { newGame } from '../../../src/logic/game';
import { serialize } from '../../../src/logic/save';
import { currentGame, hasSave, loadGame, openGame, saveGame, setGame } from '../../../src/state/game';
import { activeSlot, cleanName, emptySlot, renameSlot, savedGames, useSlot } from '../../../src/state/slots';

const game = (gems: number) => ({ ...newGame(content, 'forest', 1), gems });

describe('three saved games (Round 108)', () => {
  let store: Record<string, string>;
  beforeEach(() => {
    store = {};
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v) } });
    setGame(null);
    useSlot(1);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('shows a save from before slots as Game 1, untouched, with an id that stays', () => {
    const old = serialize(game(122));
    store[SAVE_KEY] = old;
    const [first] = savedGames();
    expect(first).toMatchObject({ slot: 1, name: 'Game 1', played: 0, summary: { monsters: 0, gems: 122 } });
    expect(savedGames()[0]!.id).toBe(first!.id);
    expect(store[SAVE_KEY]).toBe(old);
    expect(emptySlot()).toBe(2);
  });

  it('keeps games apart: playing one never changes another', () => {
    openGame(game(1), 1);
    openGame(game(2), 2);
    openGame(game(3), 3);
    expect(emptySlot()).toBeNull();
    expect(loadGame(2)).toBeNull();
    expect(activeSlot()).toBe(2);
    setGame({ ...currentGame()!, gems: 50 });
    saveGame();
    expect(savedGames().map((g) => g.summary!.gems)).toEqual([1, 50, 3]);
    expect(new Set(savedGames().map((g) => g.id)).size).toBe(3);
  });

  it('gives a replaced game a new id, and keeps the id of one brought back', () => {
    openGame(game(1), 1);
    const before = savedGames()[0]!.id;
    openGame(game(2), 1);
    expect(savedGames()[0]!.id).not.toBe(before);
    openGame(game(3), 2, { id: 'abcd1234', name: 'Dragon' });
    expect(savedGames()[1]).toMatchObject({ id: 'abcd1234', name: 'Dragon' });
  });

  it('shows a damaged save without losing it, and does not switch to it', () => {
    store[`${SAVE_KEY}.2`] = '{oops';
    expect(hasSave()).toBe(true);
    expect(savedGames()[0]).toMatchObject({ slot: 2, summary: null });
    expect(emptySlot()).toBe(1);
    expect(loadGame(2)).toMatch(/can't be read/);
    expect(activeSlot()).toBe(1);
  });

  it('renames, keeping names short and safe for a file name', () => {
    openGame(game(1), 1);
    renameSlot(1, '  Fire/../ Kid:*  ');
    expect(savedGames()[0]!.name).toBe('Fire Kid');
    renameSlot(1, ' ?? ');
    expect(savedGames()[0]!.name).toBe('Fire Kid');
    expect(cleanName('abcdefghijklmnopqrstuvwxyz')).toHaveLength(14);
  });
});
