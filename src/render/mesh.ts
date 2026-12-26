import { clamp, fbm, smooth } from '../sim/maths.ts';
import { controlsAt, heightAt, LAST_POINT, phaseAt, type Wave } from '../sim/wave.ts';

const FLOATS = 7;
const ROWS = 60;
const STEP_S = 0.3;
const V_FROM = 0.02;
const V_TO = 0.9;

/**
 * The rows never move along the cross-section, so their curve weights are worked out once.
 * This MUST match `profile` in the sim, and a test holds the two together.
 */
const rows = Array.from({ length: ROWS }, (_, r) => {
  const v = V_FROM + ((V_TO - V_FROM) * r) / (ROWS - 1);
  const at = v * (LAST_POINT - 0.001);
  const j = Math.floor(at);
  const t = at - j;
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    v,
    a: Math.max(0, j - 1) * 2,
    b: j * 2,
    c: Math.min(LAST_POINT, j + 1) * 2,
    d: Math.min(LAST_POINT, j + 2) * 2,
    wa: 0.5 * (-t + 2 * t2 - t3),
    wb: 0.5 * (2 - 5 * t2 + 3 * t3),
    wc: 0.5 * (t + 4 * t2 - 3 * t3),
    wd: 0.5 * (t3 - t2),
  };
});
const points = new Float64Array(26);

export interface WaveMesh {
  data: Float32Array<ArrayBuffer>;
  indices: Uint16Array<ArrayBuffer>;
  /** Vertices written by the last build. */
  used: number;
  indexCount: number;
}

export const createWaveMesh = (maxWidth: number): WaveMesh => {
  const cols = Math.min(Math.ceil(maxWidth / STEP_S) + 2, Math.floor(65535 / ROWS));
  const indices = new Uint16Array((cols - 1) * (ROWS - 1) * 6);
  let n = 0;
  for (let c = 0; c < cols - 1; c++)
    for (let r = 0; r < ROWS - 1; r++) {
      const a = c * ROWS + r;
      indices[n++] = a;
      indices[n++] = a + ROWS;
      indices[n++] = a + 1;
      indices[n++] = a + ROWS;
      indices[n++] = a + ROWS + 1;
      indices[n++] = a + 1;
    }
  return { data: new Float32Array(cols * ROWS * FLOATS), indices, used: 0, indexCount: 0 };
};

/** Fills the mesh from the same functions the rider stands on. Columns are fixed in the world so the surface never swims. */
export const buildWaveMesh = (m: WaveMesh, w: Wave, from: number, to: number, time: number): void => {
  const first = Math.floor(from / STEP_S);
  const cols = Math.min(Math.ceil((to - from) / STEP_S) + 2, m.data.length / (ROWS * FLOATS));
  let o = 0;
  for (let c = 0; c < cols; c++) {
    const s = (first + c) * STEP_S;
    const k = phaseAt(s, w);
    const height = heightAt(s, w);
    const boil = smooth(2.9, 3.6, k);
    controlsAt(k, points);
    for (const { v, a, b, c: e, d, wa, wb, wc, wd } of rows) {
      let z = (points[a] * wa + points[b] * wb + points[e] * wc + points[d] * wd) * height;
      let y = Math.max(0, points[a + 1] * wa + points[b + 1] * wb + points[e + 1] * wc + points[d + 1] * wd) * height;
      if (boil > 0 && v > 0.09 && v < 0.86) {
        const lump = (fbm(s * 1.5, v * 9 - time * 1.6, w.seed + 5) - 0.45) * 0.55 * boil * height;
        y = Math.max(0, y + lump * 0.7 * smooth(0.09, 0.25, v));
        z += lump * 0.5;
      }
      m.data[o] = s;
      m.data[o + 1] = y;
      m.data[o + 2] = z + w.z;
      m.data[o + 3] = v;
      m.data[o + 4] = k;
      m.data[o + 5] = clamp(y / w.height, 0, 2);
      m.data[o + 6] = height;
      o += FLOATS;
    }
  }
  m.used = o;
  m.indexCount = (cols - 1) * (ROWS - 1) * 6;
};
export const MESH_STRIDE = FLOATS;
