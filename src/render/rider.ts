import { createStage, createVolume, drawVolumeInverse, type Mat3, makeLight, type Stage, type Volume } from 'ply2d';
import { clamp, lerp } from '../sim/maths.ts';
import { type Look, pack } from './look.ts';

/** The only file that MAY import ply2d. It is young, so swapping it out MUST stay a one-file job. */

type P3 = readonly [number, number, number];
interface Pose {
  hip: P3;
  chest: P3;
  neck: P3;
  head: P3;
  frontKnee: P3;
  frontFoot: P3;
  backKnee: P3;
  backFoot: P3;
  frontShoulder: P3;
  frontElbow: P3;
  frontHand: P3;
  backShoulder: P3;
  backElbow: P3;
  backHand: P3;
}

// Metres. x runs to the nose, y towards the camera, z up from the deck.
const TALL: Pose = {
  hip: [-0.08, -0.08, 0.68],
  chest: [0.04, 0, 1.1],
  neck: [0.1, 0.03, 1.28],
  head: [0.16, 0.06, 1.45],
  frontKnee: [0.3, 0.17, 0.5],
  frontFoot: [0.36, 0, 0.07],
  backKnee: [-0.32, 0.17, 0.43],
  backFoot: [-0.44, 0, 0.07],
  frontShoulder: [0.2, 0.08, 1.21],
  frontElbow: [0.47, 0.18, 1.1],
  frontHand: [0.74, 0.18, 1.16],
  backShoulder: [-0.1, 0.02, 1.22],
  backElbow: [-0.38, 0.08, 1.2],
  backHand: [-0.6, 0.12, 1.38],
};
const LOW: Pose = {
  hip: [-0.22, -0.16, 0.42],
  chest: [0.05, 0.04, 0.74],
  neck: [0.18, 0.09, 0.87],
  head: [0.3, 0.13, 0.98],
  frontKnee: [0.36, 0.26, 0.47],
  frontFoot: [0.4, 0, 0.07],
  backKnee: [-0.28, 0.32, 0.33],
  backFoot: [-0.5, 0, 0.07],
  frontShoulder: [0.25, 0.17, 0.82],
  frontElbow: [0.52, 0.32, 0.7],
  frontHand: [0.8, 0.3, 0.78],
  backShoulder: [-0.03, 0.02, 0.88],
  backElbow: [-0.26, 0.02, 1.02],
  backHand: [-0.52, 0.04, 1.14],
};
const GRAB: Pose = {
  ...LOW,
  hip: [-0.12, -0.12, 0.42],
  frontElbow: [0.3, 0.36, 0.56],
  frontHand: [0.26, 0.3, 0.16],
  backElbow: [-0.26, -0.06, 1.12],
  backHand: [-0.44, -0.1, 1.4],
  frontKnee: [0.34, 0.2, 0.5],
  backKnee: [-0.36, 0.26, 0.42],
};

const blend = (a: P3, b: P3, t: number): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const shift = (p: P3, x: number, y: number, z: number): P3 => [p[0] + x, p[1] + y, p[2] + z];
const capsule = (p: P3, a: P3, b: P3, r1: number, r2: number): number => {
  const bx = b[0] - a[0],
    by = b[1] - a[1],
    bz = b[2] - a[2];
  const px = p[0] - a[0],
    py = p[1] - a[1],
    pz = p[2] - a[2];
  const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
  return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - lerp(r1, r2, h);
};

const PARTS = ['skin', 'hair', 'shorts', 'deck', 'rail', 'under'] as const;
type Part = (typeof PARTS)[number];
/** The part travels in the red channel, and the shader below swaps it for a ramp from the look. */
const code = (p: Part): number => (PARTS.indexOf(p) + 1) * 10;

const X0 = -1.12,
  Y0 = -0.5,
  Z0 = -0.12;

const partAt = (p: P3, pose: Pose, ppm: number): Part | null => {
  const fat = ppm < 18 ? 0.032 : 0.014;
  const crown = blend(pose.head, pose.head, 0);
  const hx = p[0] - crown[0],
    hy = p[1] - crown[1],
    hz = p[2] - crown[2];
  if (Math.hypot(hx, hy / 0.92, hz / 1.12) < 0.125 + fat) return (hx < 0.028 && hz > -0.055) || hz > 0.055 ? 'hair' : 'skin';
  if (Math.hypot(hx + 0.035, hy / 0.95, hz - 0.03) < 0.142 + fat && ((hx < 0.03 && hz > -0.09) || hz > 0.075)) return 'hair';
  const leg = 0.8;
  const shorts = Math.min(
    capsule(p, pose.hip, blend(pose.hip, pose.frontKnee, leg), 0.145, 0.112),
    capsule(p, pose.hip, blend(pose.hip, pose.backKnee, leg), 0.145, 0.112),
    capsule(p, pose.hip, blend(pose.hip, pose.chest, 0.24), 0.15, 0.145),
  );
  if (shorts < fat) return 'shorts';
  const body = Math.min(
    capsule(p, pose.frontKnee, pose.frontFoot, 0.075, 0.045),
    capsule(p, pose.backKnee, pose.backFoot, 0.075, 0.045),
    capsule(p, pose.frontFoot, shift(pose.frontFoot, 0.05, 0.13, -0.01), 0.048, 0.036),
    capsule(p, pose.backFoot, shift(pose.backFoot, 0, 0.13, -0.01), 0.048, 0.036),
    capsule(p, pose.hip, pose.chest, 0.128, 0.172),
    capsule(p, pose.frontShoulder, pose.backShoulder, 0.085, 0.085),
    capsule(p, pose.chest, pose.neck, 0.09, 0.06),
    capsule(p, pose.frontShoulder, pose.frontElbow, 0.064, 0.05),
    capsule(p, pose.frontElbow, pose.frontHand, 0.05, 0.034),
    capsule(p, pose.backShoulder, pose.backElbow, 0.064, 0.05),
    capsule(p, pose.backElbow, pose.backHand, 0.05, 0.034),
  );
  if (body < fat) return 'skin';
  const t = p[0] + 0.02;
  const at = Math.abs(t);
  if (at >= 1) return null;
  const half = 0.265 * (1 - at ** (t > 0 ? 2.1 : 3.4)) ** (t > 0 ? 0.72 : 0.6);
  const rocker = 0.2 * Math.max(0, t - 0.25) ** 2 + 0.05 * Math.max(0, -t - 0.5) ** 2;
  const thick = Math.max(0.034, 0.62 / ppm);
  const dz = p[2] - rocker;
  if (Math.abs(p[1]) >= half || Math.abs(dz) >= thick) return null;
  if (dz < -thick * 0.2) return 'under';
  return Math.abs(p[1]) > half - Math.max(0.035, 0.9 / ppm) ? 'rail' : 'deck';
};

/** Stair-stepped voxel normals make speckled shading, so each one is averaged with its neighbours. */
const softenNormals = (vol: Volume): void => {
  const from = vol.vNorm;
  if (!from) return;
  const { w, l, h, strideZ, voxId } = vol;
  const to = new Int8Array(from.length);
  for (let z = 0; z < h; z++)
    for (let y = 0; y < l; y++)
      for (let x = 0; x < w; x++) {
        const id = voxId[z * strideZ + y * w + x];
        if (!id) continue;
        let a = 0,
          b = 0,
          c = 0;
        for (let n = 0; n < 27; n++) {
          const X = x + (n % 3) - 1,
            Y = y + (((n / 3) | 0) % 3) - 1,
            Z = z + ((n / 9) | 0) - 1;
          if (X < 0 || Y < 0 || Z < 0 || X >= w || Y >= l || Z >= h) continue;
          const near = voxId[Z * strideZ + Y * w + X] * 3;
          if (near) {
            a += from[near];
            b += from[near + 1];
            c += from[near + 2];
          }
        }
        const m = 127 / (Math.hypot(a, b, c) || 1);
        to[id * 3] = a * m;
        to[id * 3 + 1] = b * m;
        to[id * 3 + 2] = c * m;
      }
  vol.vNorm = to;
};

const bake = (pose: Pose, ppm: number): Volume => {
  const w = Math.round(2.3 * ppm),
    l = Math.round(1.05 * ppm),
    h = Math.min(127, Math.round(1.85 * ppm));
  const builder = createVolume(w, l, h);
  for (let z = 0; z < h; z++)
    for (let y = 0; y < l; y++)
      for (let x = 0; x < w; x++) {
        const part = partAt([X0 + (x + 0.5) / ppm, Y0 + (y + 0.5) / ppm, Z0 + (z + 0.5) / ppm], pose, ppm);
        if (part) builder.set(x, y, z, [code(part), 0, 0]);
      }
  const vol = builder.build({ normals: true });
  softenNormals(vol);
  return vol;
};

const DEPTHS = 5;
export const POSE_COUNT = DEPTHS + 1;
export const GRAB_POSE = DEPTHS;
export const poseFor = (crouch: number): number => Math.round(clamp(crouch) * (DEPTHS - 1));

const poseOf = (index: number): Pose => {
  if (index === GRAB_POSE) return GRAB;
  const t = index / (DEPTHS - 1);
  return Object.fromEntries((Object.keys(TALL) as (keyof Pose)[]).map((k) => [k, blend(TALL[k], LOW[k], t)])) as unknown as Pose;
};

export interface Rider {
  size: number;
  /** Row and column of the feet inside the picture. */
  footX: number;
  footY: number;
  stage: Stage;
  /** Makes a pose ahead of time. Poses are built once, then reused. */
  prepare: (pose: number) => void;
  draw: (pose: number, facing: Mat3) => void;
}

export const createRider = (look: Look, ppm: number): Rider => {
  const size = Math.ceil(ppm * 4);
  const footX = size >> 1,
    footY = Math.floor(size * 0.62);
  const stage = createStage(size, size);
  const squash = 0.3;
  const light = makeLight([-0.3, 0.4, 0.85], squash);
  const ramps = PARTS.map((p) => look[p].map(pack));
  const shade = (r: number, _g: number, _b: number, nx: number, ny: number, nz: number): number => {
    const ramp = ramps[r / 10 - 1];
    const lit = clamp((nx * light.lx + ny * light.ly + nz * light.lz + 0.62) / 1.45);
    return ramp[Math.min(ramp.length - 1, Math.floor(lit * ramp.length))];
  };
  const context = { originX: footX, originY: footY, squash, lift: Math.sqrt(1 - squash * squash), light, shadeFn: shade };
  const volumes: (Volume | undefined)[] = [];
  const prepare = (pose: number): void => {
    volumes[pose] ??= bake(poseOf(pose), ppm);
  };
  const px = -X0 * ppm,
    py = -Y0 * ppm,
    pz = (0.03 - Z0) * ppm;
  const instance = { M: [1, 0, 0, 0, 1, 0, 0, 0, 1] as Mat3, bx: 0, by: 0, bz: 0, partId: 1 };
  return {
    size,
    footX,
    footY,
    stage,
    prepare,
    draw: (pose, M) => {
      prepare(pose);
      const vol = volumes[pose];
      if (!vol) return;
      stage.clear(0);
      instance.M = M;
      instance.bx = -(M[0] * px + M[1] * py + M[2] * pz);
      instance.by = -(M[3] * px + M[4] * py + M[5] * pz);
      instance.bz = -(M[6] * px + M[7] * py + M[8] * pz);
      drawVolumeInverse(stage, vol, instance, context);
    },
  };
};
