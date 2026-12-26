export const clamp = (x: number, lo = 0, hi = 1): number => (x < lo ? lo : Math.min(x, hi));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Wraps an angle to the range -PI to PI. */
export const wrap = (a: number): number => {
  const t = (a + Math.PI) % (Math.PI * 2);
  return t < 0 ? t + Math.PI : t - Math.PI;
};

/** Integer lattice hash. The water shader has a copy, but nothing depends on the two matching. */
export const hash = (x: number, y: number, seed: number): number => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export const noise = (x: number, y: number, seed: number): number => {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let u = x - xi;
  let v = y - yi;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const top = lerp(hash(xi, yi, seed), hash(xi + 1, yi, seed), u);
  return lerp(top, lerp(hash(xi, yi + 1, seed), hash(xi + 1, yi + 1, seed), u), v);
};

export const fbm = (x: number, y: number, seed: number, octaves = 3): number => {
  let sum = 0;
  let weight = 0.5;
  let total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += weight * noise(x, y, seed + i * 17);
    total += weight;
    x *= 2.03;
    y *= 2.03;
    weight *= 0.5;
  }
  return sum / total;
};
