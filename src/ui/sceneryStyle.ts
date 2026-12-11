// Scenery styles (owner, 2026-12-11: "enhance the graphics"): the sky, the far-away scenery and the
// weather for each place, used behind battles (BattleScene) and over the map (MapScene). Plain data
// and math only, so tests can check it without Phaser; the drawing is in scenery.ts.

/** Things that float over a place: falling snow, drifting leaves, blowing sand, rising embers... */
export type Weather = 'leaves' | 'sparkles' | 'sand' | 'snow' | 'embers' | 'sparks' | 'pollen';

/** What stands on the horizon behind a battle. */
export type Skyline = 'trees' | 'sea' | 'dunes' | 'mountains' | 'volcano' | 'factory' | 'village';

export interface SceneryStyle {
  /** Sky color at the top and at the horizon. */
  skyTop: number;
  skyLow: number;
  skyline: Skyline;
  /** Main and darker color of the far-away scenery. */
  far: number;
  farDark: number;
  weather: Weather;
  /** A sun (or moon-like glow for the Volcano) in the sky. */
  sun: number | null;
  /** Clouds (or smoke) drifting across. */
  clouds: number | null;
}

const STYLES: Record<string, SceneryStyle> = {
  forest: { skyTop: 0x5fb3ff, skyLow: 0xc8ecff, skyline: 'trees', far: 0x3f8f3a, farDark: 0x2a6a2a, weather: 'leaves', sun: 0xfff3a0, clouds: 0xffffff },
  beach: { skyTop: 0x3ea8ff, skyLow: 0xd6f4ff, skyline: 'sea', far: 0x2e86c1, farDark: 0x1d6aa0, weather: 'sparkles', sun: 0xffe066, clouds: 0xffffff },
  desert: { skyTop: 0xffb347, skyLow: 0xffe9b0, skyline: 'dunes', far: 0xe8b860, farDark: 0xc98f3a, weather: 'sand', sun: 0xfff1a8, clouds: null },
  snowy: { skyTop: 0x9cc7ef, skyLow: 0xeef6ff, skyline: 'mountains', far: 0x7fa6cc, farDark: 0x5a7fa6, weather: 'snow', sun: null, clouds: 0xf4f8fb },
  volcano: { skyTop: 0x2a0f12, skyLow: 0xa8382a, skyline: 'volcano', far: 0x3a1c1c, farDark: 0x241010, weather: 'embers', sun: null, clouds: 0x5a4a4a },
  factory: { skyTop: 0x6a7686, skyLow: 0xc9d1da, skyline: 'factory', far: 0x5c6672, farDark: 0x3a4048, weather: 'sparks', sun: null, clouds: 0x9aa2ac },
  ansonville: { skyTop: 0x6cc0ff, skyLow: 0xdff3ff, skyline: 'village', far: 0x6fae4f, farDark: 0x4f8a3a, weather: 'pollen', sun: 0xfff3a0, clouds: 0xffffff },
};

/** The scenery for a biome id ("forest" ... "factory"), or Ansonville's for anything else. */
export function sceneryFor(biomeId: string | null | undefined): SceneryStyle {
  return STYLES[biomeId ?? ''] ?? STYLES.ansonville!;
}

/** Every place that has its own scenery. */
export const SCENERY_IDS = Object.keys(STYLES);

/** How weather moves: pixels per second down (negative = up) and sideways, size, colors, how many. */
export interface WeatherLook {
  fall: number;
  drift: number;
  size: [number, number];
  colors: number[];
  count: number;
  /** Turns while it moves (leaves), or twinkles in place (sparkles). */
  spin: boolean;
  twinkle: boolean;
  /** An edge color, so white snow shows on white ground. */
  outline?: number;
}

export function weatherLook(w: Weather): WeatherLook {
  switch (w) {
    case 'snow':
      return { fall: 40, drift: 12, size: [3, 6], colors: [0xffffff, 0xeef6ff], count: 46, spin: false, twinkle: false, outline: 0x8fb4dc };
    case 'leaves':
      return { fall: 34, drift: 26, size: [4, 7], colors: [0x6fbf4a, 0x9bd35a, 0xe0a030], count: 16, spin: true, twinkle: false };
    case 'sand':
      return { fall: 8, drift: 120, size: [1.5, 3], colors: [0xf0c878, 0xe0a850], count: 34, spin: false, twinkle: false };
    case 'embers':
      return { fall: -42, drift: 10, size: [2, 4.5], colors: [0xff7a1a, 0xffb347, 0xff4a1a], count: 30, spin: false, twinkle: true };
    case 'sparks':
      return { fall: 60, drift: -18, size: [1.5, 2.5], colors: [0xffe066, 0xfff3c0, 0x9fd8ff], count: 18, spin: false, twinkle: true };
    case 'sparkles':
      return { fall: 0, drift: 6, size: [2, 4], colors: [0xffffff, 0xd6f4ff], count: 18, spin: false, twinkle: true };
    case 'pollen':
      return { fall: -6, drift: 14, size: [1.5, 3], colors: [0xfff3a0, 0xffffff], count: 16, spin: false, twinkle: true };
  }
}

/** A color part way from a to b (t from 0 to 1), for sky gradients. */
export function mixColor(a: number, b: number, t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const ch = (shift: number) => {
    const x = (a >> shift) & 0xff;
    const y = (b >> shift) & 0xff;
    return Math.round(x + (y - x) * c) << shift;
  };
  return ch(16) | ch(8) | ch(0);
}
