import { describe, expect, it } from 'vitest';
import { directionWords, isRareSpawn, isVeryRare, rareSpawnBanner } from '../../../src/logic/rareSpawn';
import { realContent } from '../helpers';

const content = realContent();

describe('rare spawns (Round 96)', () => {
  it('dragon eggs and their cyborgs are very rare; ordinary and evolved monsters are not', () => {
    expect(isVeryRare(content, 'forest-dragon-egg')).toBe(true);
    expect(isVeryRare(content, 'cyborg-forest-dragon-egg')).toBe(true);
    expect(isVeryRare(content, 'frostpaw')).toBe(false);
    expect(isVeryRare(content, 'peggy')).toBe(false);
    expect(isVeryRare(content, 'scout')).toBe(false);
  });

  it('only dragon eggs are announced, not Big Monsters', () => {
    expect(isRareSpawn(content, { species: 'frostpaw', level: 5, big: true })).toBe(false);
    expect(isRareSpawn(content, { species: 'cyborg-metal-dragon-egg', level: 5, big: false })).toBe(true);
    expect(isRareSpawn(content, { species: 'ice-dragon-egg', level: 5, big: false })).toBe(true);
    expect(isRareSpawn(content, { species: 'frostpaw', level: 5, big: false })).toBe(false);
  });

  it('says which way to walk in kid words', () => {
    const me = { x: 20, y: 20 };
    expect(directionWords(me, { x: 21, y: 21 })).toBe('right next to you');
    expect(directionWords(me, { x: 10, y: 10 })).toBe('up and to the left of you');
    expect(directionWords(me, { x: 30, y: 28 })).toBe('down and to the right of you');
    expect(directionWords(me, { x: 20, y: 5 })).toBe('up from you');
    expect(directionWords(me, { x: 21, y: 32 })).toBe('down from you');
    expect(directionWords(me, { x: 2, y: 22 })).toBe('to the left of you');
  });

  it('the banner names the monster in capitals, and the place and direction', () => {
    const b = rareSpawnBanner(content, { species: 'ice-dragon-egg', level: 5, big: true }, 'the Snowy', { x: 20, y: 20 }, { x: 10, y: 10 });
    expect(b).toEqual({ title: 'A BIG RARE ICE DRAGON EGG APPEARED!', where: 'In the Snowy, up and to the left of you!' });
    expect(rareSpawnBanner(content, { species: 'ice-dragon-egg', level: 5, big: false }, 'Ansonville', { x: 0, y: 0 }, { x: 9, y: 0 }).title).toBe(
      'A RARE ICE DRAGON EGG APPEARED!',
    );
  });
});
