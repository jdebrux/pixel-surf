import { clamp, fbm, lerp, noise, smooth } from './maths.ts';

/**
 * Five cross-sections of a breaking wave, as (z towards the beach, y up) in wave heights.
 * Order: flat, trough, lower, mid, upper, ceiling, tip in, tip out, lip top, crest, then the back.
 * Physics and picture MUST both read this one shape, or the rider is thrown where they disagree.
 */
const SECTIONS = [
  // Open shoulder.
  [
    3, 0, 1.7, 0, 1.05, 0.1, 0.55, 0.32, 0.22, 0.58, 0.06, 0.71, 0, 0.76, -0.03, 0.77, -0.12, 0.78, -0.25, 0.76, -0.8, 0.5, -1.6, 0.15, -3,
    0,
  ],
  // Steep face.
  [3, 0, 1.35, 0, 0.72, 0.08, 0.27, 0.34, 0.08, 0.66, 0.04, 0.87, 0.08, 0.96, 0.1, 1, 0, 1.03, -0.16, 1, -0.75, 0.62, -1.6, 0.2, -3, 0],
  // Lip pitching.
  [
    3, 0, 1.2, 0, 0.55, 0.06, 0.06, 0.3, -0.05, 0.66, 0.16, 0.93, 0.58, 0.84, 0.66, 0.88, 0.42, 1.06, 0.02, 1.07, -0.7, 0.68, -1.6, 0.22,
    -3, 0,
  ],
  // Closed tube.
  [
    3, 0, 1.2, 0, 0.52, 0.04, -0.02, 0.28, -0.08, 0.64, 0.26, 0.93, 0.98, 0.16, 1.12, 0.14, 0.8, 0.84, 0.22, 1.05, -0.65, 0.68, -1.6, 0.22,
    -3, 0,
  ],
  // White water.
  [3, 0, 1.75, 0, 1.55, 0.2, 1.3, 0.42, 1.02, 0.6, 0.75, 0.72, 0.55, 0.78, 0.4, 0.8, 0.2, 0.8, 0, 0.78, -0.7, 0.52, -1.6, 0.18, -3, 0],
].map((s) => Float64Array.from(s));

export const LAST_POINT = 12;
export const TROUGH = 1 / LAST_POINT;

export interface Wave {
  seed: number;
  height: number;
  tubeLength: number;
  /** Height of the far shoulder, as a share of full height. */
  shoulder: number;
  /** How many tube lengths the shoulder takes to fade. */
  taper: number;
  z: number;
  /** Where the lip is breaking now, in metres along the crest. */
  pocket: number;
}

const spline = (a: number, b: number, c: number, d: number, t: number): number =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

const control = (phase: number, point: number, axis: 0 | 1): number => {
  const i = phase | 0;
  const at = (point < 0 ? 0 : Math.min(point, LAST_POINT)) * 2 + axis;
  return lerp(SECTIONS[i][at], SECTIONS[i + 1][at], phase - i);
};

/** Writes all 13 control points for one break phase, so a whole column of the mesh can share them. */
export const controlsAt = (phase: number, out: Float64Array): void => {
  const k = clamp(phase, 0, 3.999);
  const i = k | 0;
  for (let n = 0; n < 26; n++) out[n] = lerp(SECTIONS[i][n], SECTIONS[i + 1][n], k - i);
};

/** Reads one axis of the cross-section. `v` runs from 0 at the flat, over the lip, to 1 behind. */
export const profile = (phase: number, v: number, axis: 0 | 1): number => {
  const k = clamp(phase, 0, 3.999);
  const t = clamp(v) * (LAST_POINT - 0.001);
  const j = t | 0;
  const p = spline(control(k, j - 1, axis), control(k, j, axis), control(k, j + 1, axis), control(k, j + 2, axis), t - j);
  return axis === 1 && p < 0 ? 0 : p;
};

/** Break phase at `s`: 0 open shoulder, 1 steep, 2 pitching, 3 closed tube, 4 white water. */
export const phaseAt = (s: number, w: Wave): number => {
  const x = (s - w.pocket) / w.tubeLength;
  if (x > 9) return 0.05;
  if (x < -2.5) return 4;
  const base =
    x > 0 ? 1.45 * Math.exp(-x * 1.25) + 0.05 : x > -1 ? lerp(3, 1.45, smooth(-1, 0, x) * 0.6 + (x + 1) * 0.4) : 3 + smooth(-1, -1.45, x);
  const ragged = x < 1 ? (fbm(s * 1.3, 3, w.seed) - 0.5) * 0.35 * smooth(2, 0.3, Math.abs(x) + 0.2) : 0;
  return clamp(base + ragged, 0, 4);
};

export const heightAt = (s: number, w: Wave): number => {
  const x = (s - w.pocket) / w.tubeLength;
  const shoulder = lerp(1, w.shoulder, smooth(0.2, w.taper, x));
  return w.height * shoulder * (1 - 0.22 * smooth(-1.2, -3, x)) * (0.96 + 0.08 * noise(s * 0.5, 1, w.seed));
};

/** The highest rideable point. It drops as the lip throws, because the face above it overhangs. */
export const lipAt = (phase: number): number => lerp(5.9, 4.6, smooth(0.9, 2, phase)) / LAST_POINT;

/** Peel speed varies by stretch of reef, so it depends on place, never on time. The first stretch is gentler, to let the rider settle. */
export const peelAt = (pocket: number, base: number, variety: number, seed: number): number =>
  base *
  lerp(0.84, 1, smooth(10, 110, pocket)) *
  (1 + variety * 2 * (noise(pocket / 38, 5, seed) - 0.5) + variety * 0.6 * (noise(pocket / 13, 6, seed) - 0.5));
