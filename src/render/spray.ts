import { clamp } from '../sim/maths.ts';
import { heightAt, phaseAt, profile, type Wave } from '../sim/wave.ts';
import { type Camera, depthOf, projectX, projectY } from './camera.ts';

const MAX = 2600;
export const DOT_FLOATS = 4;

/** Water in the air, and foam lying on the wave. Drawing only: it MUST NOT feed back into the sim. */
export interface Spray {
  dots: Float32Array<ArrayBuffer>;
  /** Dots that sit behind the rider come first, then the ones in front. */
  behind: number;
  total: number;
  clear: () => void;
  throwDrop: (x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, front?: boolean) => void;
  layFoam: (s: number, v: number, life: number) => void;
  update: (dt: number, wave: Wave) => void;
  place: (camera: Camera, foamSlot: number, foamSteps: number, wave: Wave) => void;
}

export const surfacePoint = (w: Wave, s: number, v: number, out: Float64Array): void => {
  const k = phaseAt(s, w);
  const height = heightAt(s, w);
  out[0] = s;
  out[1] = profile(k, v, 1) * height;
  out[2] = profile(k, v, 0) * height + w.z;
  out[3] = k;
};

export const createSpray = (): Spray => {
  // One slot each: x or s, y or v, z, three speeds, life left, full life, and a kind.
  const F = 9;
  const pool = new Float32Array(MAX * F);
  const dots = new Float32Array(MAX * 2 * DOT_FLOATS);
  const point = new Float64Array(4);
  let next = 0;
  const add = (a: number, b: number, c: number, d: number, e: number, f: number, life: number, kind: number): void => {
    const o = next * F;
    next = (next + 1) % MAX;
    pool[o] = a;
    pool[o + 1] = b;
    pool[o + 2] = c;
    pool[o + 3] = d;
    pool[o + 4] = e;
    pool[o + 5] = f;
    pool[o + 6] = life;
    pool[o + 7] = life;
    pool[o + 8] = kind;
  };
  const spray: Spray = {
    dots,
    behind: 0,
    total: 0,
    clear: () => pool.fill(0),
    throwDrop: (x, y, z, vx, vy, vz, life, front = false) => add(x, y, z, vx, vy, vz, life, front ? 2 : 1),
    layFoam: (s, v, life) => add(s, v, 0, 0, 0, 0, life, 3),
    update: (dt, wave) => {
      const slow = Math.exp(-1.1 * dt);
      for (let o = 0; o < pool.length; o += F) {
        if (pool[o + 6] <= 0) continue;
        pool[o + 6] -= dt;
        if (pool[o + 8] === 3) {
          // Foam rides the water up the face, slowing as it climbs.
          pool[o + 1] += dt * 0.085 * (1 - pool[o + 1] * 1.6) * (wave.height > 0 ? 4.2 / wave.height : 1);
          continue;
        }
        pool[o + 4] -= 9.8 * dt;
        pool[o + 3] *= slow;
        pool[o + 5] *= slow;
        pool[o] += pool[o + 3] * dt;
        pool[o + 1] += pool[o + 4] * dt;
        pool[o + 2] += pool[o + 5] * dt;
        if (pool[o + 1] < 0) pool[o + 6] = 0;
      }
    },
    place: (camera, slot, steps, wave) => {
      let n = 0;
      for (let pass = 0; pass < 2; pass++) {
        for (let o = 0; o < pool.length; o += F) {
          const life = pool[o + 6];
          if (life <= 0 || (pool[o + 8] === 2) !== (pass === 1)) continue;
          let x = pool[o],
            y = pool[o + 1],
            z = pool[o + 2];
          let lift = 0.05;
          if (pool[o + 8] === 3) {
            surfacePoint(wave, x, y, point);
            if (point[3] > 2.7) continue;
            y = point[1];
            z = point[2];
            lift = 0.5;
          }
          const depth = depthOf(y, z);
          x = Math.round(projectX(camera, x, depth) - 0.5);
          y = Math.round(projectY(camera, y, z, depth) - 0.5);
          if (x < 0 || y < 0 || x >= camera.width || y >= camera.height) continue;
          const fresh = life / pool[o + 7];
          const o4 = n * DOT_FLOATS;
          dots[o4] = x;
          dots[o4 + 1] = y;
          dots[o4 + 2] = depth - lift;
          dots[o4 + 3] = slot + clamp(Math.floor((0.3 + fresh * 0.85) * steps), 0, steps - 1);
          n++;
          if (fresh > 0.62) {
            dots.copyWithin(n * DOT_FLOATS, o4, o4 + DOT_FLOATS);
            dots[n * DOT_FLOATS] = x + 1;
            n++;
          }
        }
        if (pass === 0) spray.behind = n;
      }
      spray.total = n;
    },
  };
  return spray;
};
