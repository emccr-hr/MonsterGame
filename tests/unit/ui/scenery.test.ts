import { describe, expect, it } from 'vitest';
import { mixColor, SCENERY_IDS, sceneryFor, weatherLook } from '../../../src/ui/sceneryStyle';
import { realContent } from '../helpers';

const content = realContent();

describe('scenery (owner, 2026-12-11)', () => {
  it('every biome and Ansonville has its own scenery', () => {
    for (const b of content.biomes) expect(SCENERY_IDS, b.id).toContain(b.id);
    expect(SCENERY_IDS).toContain('ansonville');
    expect(new Set(content.biomes.map((b) => sceneryFor(b.id).skyline)).size).toBe(content.biomes.length);
  });

  it('weather fits each place', () => {
    expect(sceneryFor('snowy').weather).toBe('snow');
    expect(sceneryFor('volcano').weather).toBe('embers');
    expect(sceneryFor('desert').weather).toBe('sand');
    expect(sceneryFor(null)).toEqual(sceneryFor('ansonville'));
    expect(sceneryFor('nowhere')).toEqual(sceneryFor('ansonville'));
    expect(weatherLook('embers').fall).toBeLessThan(0); // embers rise
    expect(weatherLook('snow').fall).toBeGreaterThan(0);
  });

  it('mixes colors for the sky', () => {
    expect(mixColor(0x000000, 0xffffff, 0)).toBe(0x000000);
    expect(mixColor(0x000000, 0xffffff, 1)).toBe(0xffffff);
    expect(mixColor(0x000000, 0x204060, 0.5)).toBe(0x102030);
    expect(mixColor(0x000000, 0xffffff, 2)).toBe(0xffffff);
  });
});
