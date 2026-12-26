import { clamp, lerp, smooth, wrap } from './maths.ts';
import type { Tuning } from './tuning.ts';
import { heightAt, lipAt, peelAt, phaseAt, profile, TROUGH, type Wave } from './wave.ts';

export const STEP = 1 / 120;

export interface Input {
  /** Where the player points, screen-wise. Right is along the wave, up is towards the lip. */
  x: number;
  y: number;
  /** Held to crouch, released to extend. */
  crouch: boolean;
}

/** Break phase past which the lip takes the rider with it. Before that it only knocks them down the face. */
const THROWS = 2.35;

/** Speed below which the board no longer planes. */
const STALLED = 2.2;

/** How far out in front of the wave the board can run. Any further leaves the picture. */
export const FLAT_EDGE = 0.045;

export type Mode = 'ride' | 'air' | 'wipeout';
export type Ending = '' | 'caught' | 'pitched' | 'landing' | 'left behind' | 'off the shoulder';

export interface Sim {
  tick: number;
  mode: Mode;
  ending: Ending;
  /** Seconds since the ride ended. */
  overFor: number;
  wave: Wave;
  /** Metres along the crest. */
  s: number;
  /** Place on the face, as a share of the cross-section. */
  v: number;
  /** Speed along the crest and up the face, in metres per second. */
  vs: number;
  va: number;
  heading: number;
  turn: number;
  crouch: number;
  /** How hard the rider is pressed into the board, in multiples of standing still. */
  load: number;
  /** Height above the lip while in the air. */
  air: number;
  vAir: number;
  foamFor: number;
  slowFor: number;
  tubeFor: number;
  phase: number;
  topSpeed: number;
  tubeTime: number;
  airTime: number;
}

export const createSim = (seed: number, t: Tuning): Sim => {
  const wave: Wave = { seed, height: t.waveHeight, tubeLength: t.tubeLength, shoulder: 0.32, taper: 6.5, z: 0, pocket: 0 };
  return {
    tick: 0,
    mode: 'ride',
    ending: '',
    overFor: 0,
    wave,
    s: 5,
    v: 0.4,
    vs: 6.5,
    va: -1.5,
    heading: -0.5,
    turn: 0,
    crouch: 0.3,
    load: 1,
    air: 0,
    vAir: 0,
    foamFor: 0,
    slowFor: 0,
    tubeFor: 0,
    phase: 0.4,
    topSpeed: 0,
    tubeTime: 0,
    airTime: 0,
  };
};

export const speedOf = (r: Sim): number => Math.hypot(r.vs, r.va);

const end = (r: Sim, why: Ending): void => {
  r.mode = 'wipeout';
  r.ending = why;
  r.overFor = 0;
};

const steer = (r: Sim, input: Input, t: Tuning, dt: number): void => {
  const push = Math.min(1, Math.hypot(input.x, input.y));
  const speed = speedOf(r);
  let want = -t.sag;
  let effort = 0.3;
  if (push > 0.2) {
    want = Math.atan2(input.y, input.x);
    effort = push;
  }
  let gap = wrap(want - r.heading);
  // Half turns are ambiguous. Going over the top low down and dropping from up high keeps them on the face.
  if (Math.abs(gap) > 2.5) {
    const overTop = r.v < 0.3;
    if (overTop && gap < 0) gap += Math.PI * 2;
    if (!overTop && gap > 0) gap -= Math.PI * 2;
  }
  const air = r.mode === 'air';
  const bite = air ? 1.5 : smooth(0.5, 5, speed) * (1 - 0.3 * smooth(9, 17, speed));
  const most = t.turnRate * bite * effort * (1 + 0.25 * r.crouch);
  const target = clamp(gap * 6, -most, most);
  r.turn += (target - r.turn) * Math.min(1, t.turnWeight * dt);
  r.heading = wrap(r.heading + r.turn * dt);
};

const ride = (r: Sim, input: Input, t: Tuning, dt: number): void => {
  const w = r.wave;
  const k = r.phase;
  const height = heightAt(r.s, w);
  const e = 0.004;
  const dz = (profile(k, r.v + e, 0) - profile(k, r.v - e, 0)) * height;
  const dy = (profile(k, r.v + e, 1) - profile(k, r.v - e, 1)) * height;
  // Metres of face per unit of `v`.
  const stretch = Math.max(1, Math.hypot(dz, dy) / (2 * e));
  const slope = clamp(dy / (2 * e * stretch), 0, 1);
  const up = profile(k, r.v, 1);
  const flow = t.upflow * (1 - 0.8 * up) * smooth(0.03, 0.16, r.v) * smooth(0.02, 0.5, k);

  r.va -= t.gravity * slope * dt;

  // Fins: sideways slip is pushed out, and part of its energy comes back as drive.
  const c = Math.cos(r.heading);
  const n = Math.sin(r.heading);
  const relUp = r.va - flow;
  let along = r.vs * c + relUp * n;
  let slip = relUp * c - r.vs * n;
  const shed = clamp(slip * (1 - Math.exp(-t.grip * dt)), -t.gripLimit * dt, t.gripLimit * dt);
  const after = slip - shed;
  // A held line earns less drive than a turn, so standing still on the wave MUST lose it.
  const keep = lerp(t.trimKeep, t.carveKeep, smooth(0.25, 1.4, Math.abs(r.turn)));
  const spare = Math.max(0, (slip * slip - after * after) * keep);
  along = (along < 0 ? -1 : 1) * Math.sqrt(along * along + spare);
  slip = after;

  // The body presses harder in a bottom turn and goes light over the top.
  const sideways = r.turn * Math.max(0, along) + t.gravity * slope * c;
  const flat = t.gravity * Math.sqrt(1 - slope * slope);
  r.load = Math.hypot(flat, sideways) / t.gravity;

  // Extending under load does work on the board; crouching under load gives it back.
  const before = r.crouch;
  r.crouch = clamp(before + (input.crouch ? 5 : -7) * dt);
  const work = (before - r.crouch) * t.pumpReach * r.load * t.gravity;
  along += work / Math.max(4, Math.abs(along));

  const foam = smooth(2.75, 3.1, k);
  const flats = smooth(TROUGH * 1.3, TROUGH * 0.4, r.v);
  const drag = t.drag * (1 - 0.18 * r.crouch) * (1 + 1.6 * flats + 5 * foam);
  along -= drag * along * Math.abs(along) * dt;

  r.vs = along * c - slip * n;
  r.va = along * n + slip * c + flow;
  r.s += r.vs * dt;
  r.v += (r.va / stretch) * dt;
  if (r.v < FLAT_EDGE) {
    r.v = FLAT_EDGE;
    r.va = Math.max(0, r.va);
  }

  r.phase = phaseAt(r.s, w);
  const lip = lipAt(r.phase);
  if (r.v >= lip) {
    if (r.phase > THROWS) {
      end(r, 'pitched');
      return;
    }
    const launch = r.va * 0.8 + (input.crouch ? 0 : r.crouch * t.pop);
    if (launch > 2.6 && n > 0.25 && r.phase < 1.75) {
      r.mode = 'air';
      r.air = 0;
      r.vAir = launch;
      r.v = lip;
      return;
    }
    // Too slow to launch: the lip turns the board back down.
    r.v = lip;
    r.va = Math.min(r.va, 0) - 0.4;
    r.vs *= r.phase > 1.75 ? 0.99 : 0.997;
    if (Math.sin(r.heading) > 0) r.turn = Math.min(r.turn, -t.turnRate * 0.7);
  }

  const inTube = r.phase > 1.55 && r.phase < 2.95 && r.v < lip;
  r.tubeFor = inTube ? r.tubeFor + dt : 0;
  if (inTube) r.tubeTime += dt;
  r.foamFor = r.phase >= 2.95 ? r.foamFor + dt : Math.max(0, r.foamFor - dt * 2);
  if (r.foamFor > 0.4) {
    end(r, speedOf(r) < STALLED ? 'left behind' : 'caught');
    return;
  }
  if ((r.s - w.pocket) / w.tubeLength > 7.5) {
    end(r, 'off the shoulder');
    return;
  }
};

const fly = (r: Sim, input: Input, t: Tuning, dt: number): void => {
  r.crouch = clamp(r.crouch + (input.crouch ? 5 : -3) * dt);
  r.vAir -= t.airGravity * dt;
  r.air += r.vAir * dt;
  r.s += r.vs * dt;
  r.airTime += dt;
  r.phase = phaseAt(r.s, r.wave);
  if (r.air > 0) return;
  r.air = 0;
  r.mode = 'ride';
  const fall = -r.vAir;
  const travel = Math.atan2(-fall, r.vs);
  const miss = Math.abs(wrap(r.heading - travel));
  if (r.phase > 1.9) {
    end(r, 'pitched');
    return;
  }
  if (miss > t.forgiveness) {
    end(r, 'landing');
    return;
  }
  r.v = lipAt(r.phase) - 0.012;
  const clean = 1 - 0.45 * (miss / t.forgiveness) ** 2;
  r.vs *= clean;
  r.va = -fall * 0.85 * clean;
};

/** Advances one fixed step. The same seed, tuning and inputs MUST always give the same ride. */
export const stepSim = (r: Sim, input: Input, t: Tuning): void => {
  const dt = STEP;
  const w = r.wave;
  r.tick++;
  w.height = t.waveHeight;
  w.tubeLength = t.tubeLength;
  w.pocket += peelAt(w.pocket, t.peelSpeed, t.peelVariety, w.seed) * dt;
  if (r.mode === 'wipeout') {
    r.overFor += dt;
    r.vs = lerp(r.vs, 0, Math.min(1, 2.2 * dt));
    r.s += r.vs * dt;
    r.phase = phaseAt(r.s, w);
    return;
  }
  steer(r, input, t, dt);
  if (r.mode === 'air') fly(r, input, t, dt);
  else ride(r, input, t, dt);
  r.topSpeed = Math.max(r.topSpeed, speedOf(r));
  // A stalled rider is usually picked up again when the steep water arrives, so only a long stall counts.
  r.slowFor = r.mode === 'ride' && speedOf(r) < STALLED ? r.slowFor + dt : 0;
  if (r.slowFor > 2.5) end(r, 'left behind');
};

/** Folds the whole state into one number, so two rides can be compared exactly. */
export const fingerprint = (r: Sim): number => {
  const f = new Float64Array([
    r.tick,
    r.s,
    r.v,
    r.vs,
    r.va,
    r.heading,
    r.turn,
    r.crouch,
    r.air,
    r.vAir,
    r.foamFor,
    r.slowFor,
    r.wave.pocket,
    r.topSpeed,
  ]);
  let h = 2166136261;
  for (const b of new Uint8Array(f.buffer)) h = Math.imul(h ^ b, 16777619);
  return h >>> 0;
};

/** How far ahead of the break the rider is, in tube lengths. */
export const lead = (r: Sim): number => (r.s - r.wave.pocket) / r.wave.tubeLength;
export const faceShare = (r: Sim): number => clamp((r.v - TROUGH) / (lipAt(r.phase) - TROUGH));
