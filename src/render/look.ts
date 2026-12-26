/** The coast look. Ramps run dark to light, and a new place MUST only need a new table like this. */
export const COAST = {
  far: ['#1d5c78', '#2a7890', '#358aa0', '#4aa3b5', '#63b4c0'],
  near: ['#143f58', '#1b5570', '#27718a', '#3a8fa5', '#55a9b8', '#7cc6cc'],
  face: ['#0c2438', '#0f3048', '#164a62', '#1f6480', '#2f8199', '#58aab8', '#93d0cc'],
  foam: ['#4f9fae', '#86c8c8', '#bfe2d4', '#e9f3da', '#f6fae8'],
  leaf: ['#16302a', '#24493a', '#3c6a3e', '#5f8d49'],
  line: ['#7f8f95'],
  sky: ['#4d8ea6', '#5a9bb0', '#8fb5b8', '#b6cbbf', '#dbe8d2'],
  rock: ['#2b2830', '#3d343a', '#54464a', '#6d5a56', '#86705f'],
  skin: ['#5d3a2e', '#9a6247', '#cf9268', '#e9b98a'],
  hair: ['#1c1a22', '#2c2830'],
  shorts: ['#7a2420', '#b8402c', '#e0633a'],
  deck: ['#e8d9a8', '#f6f0d2'],
  rail: ['#c23f2a', '#ee6a3c'],
  under: ['#b7a878', '#dccd9c'],
} as const;

export type Look = Record<keyof typeof COAST, readonly string[]>;

/** Packs `#rrggbb` the way a little-endian canvas buffer stores it. */
export const pack = (hex: string): number => {
  const n = Number.parseInt(hex.slice(1), 16);
  return (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
};

const WATER = ['far', 'near', 'face', 'foam', 'leaf', 'line'] as const;
export type WaterRamp = (typeof WATER)[number];

/** Lays the water ramps end to end. Slot 0 is kept empty and means sky. */
export const buildPalette = (look: Look) => {
  const colours = new Float32Array(32 * 3);
  const start = {} as Record<WaterRamp, number>;
  const size = {} as Record<WaterRamp, number>;
  let at = 1;
  for (const name of WATER) {
    start[name] = at;
    size[name] = look[name].length;
    for (const hex of look[name]) {
      const n = Number.parseInt(hex.slice(1), 16);
      colours.set([(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255], at * 3);
      at++;
    }
  }
  return { colours, start, size };
};
export type Palette = ReturnType<typeof buildPalette>;
