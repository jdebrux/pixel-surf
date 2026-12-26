import { describe, expect, it } from 'vitest';
import { type Bot, carver, flailer, handsOff, holder, human, masher } from '../src/sim/bots.ts';
import { rideOut } from '../src/sim/report.ts';
import { createSim, fingerprint, type Input, speedOf, stepSim } from '../src/sim/sim.ts';
import { defaultTuning, TUNING_KEYS, TUNING_SPEC } from '../src/sim/tuning.ts';

const tuning = defaultTuning();
const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1);
const rides = (make: (seed: number) => Bot) => SEEDS.map((seed) => rideOut(make(seed), seed, tuning));
const seconds = (make: (seed: number) => Bot) => rides(make).map((r) => r.tick / 120);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe('what the physics rewards', () => {
  const skilled = seconds(() => carver());
  const straight = seconds(() => holder(1, 0));

  it('loses the wave when nobody steers', () => {
    expect(Math.max(...seconds(() => handsOff()))).toBeLessThan(25);
  });

  it('loses the wave when the rider only holds a line', () => {
    expect(mean(straight)).toBeLessThan(15);
  });

  it('lets linked turns ride far longer than a held line', () => {
    expect(mean(skilled)).toBeGreaterThan(mean(straight) * 3.5);
  });

  it('gives nothing for tapping crouch without timing', () => {
    expect(mean(seconds(() => masher()))).toBeLessThan(mean(straight) * 1.25);
  });

  it('pays for pumping in speed, without costing the ride', () => {
    const pumped = rides(() => carver());
    const flat = rides(() => carver(false));
    expect(mean(pumped.map((r) => r.topSpeed))).toBeGreaterThan(mean(flat.map((r) => r.topSpeed)) * 1.12);
    expect(mean(pumped.map((r) => r.tick))).toBeGreaterThan(mean(flat.map((r) => r.tick)) * 0.85);
  });

  it('gives a rider with ordinary reactions time to learn', () => {
    expect(mean(seconds(() => human(0.35)))).toBeGreaterThan(20);
    expect(mean(seconds(() => human()))).toBeGreaterThan(mean(straight) * 1.6);
  });

  it('punishes flailing', () => {
    expect(mean(seconds((seed) => flailer(seed)))).toBeLessThan(6);
  });
});

describe('simulation safety', () => {
  it('replays exactly from the same seed and inputs', () => {
    for (const seed of [1, 9, 77])
      expect(fingerprint(rideOut(flailer(seed), seed, tuning))).toBe(fingerprint(rideOut(flailer(seed), seed, tuning)));
    expect(fingerprint(rideOut(carver(), 4, tuning))).toBe(fingerprint(rideOut(carver(), 4, tuning)));
  });

  it('stays finite and on the wave at every slider limit', () => {
    for (const key of TUNING_KEYS)
      for (const limit of [TUNING_SPEC[key][1], TUNING_SPEC[key][2]]) {
        const t = { ...tuning, [key]: limit };
        const sim = createSim(5, t);
        const input: Input = { x: 0, y: 0, crouch: false };
        const bot = flailer(11);
        for (let i = 0; i < 1200; i++) {
          bot(sim, input);
          stepSim(sim, input, t);
          expect(Number.isFinite(sim.s + sim.v + sim.vs + sim.va + sim.heading + sim.air), `${key}=${limit}`).toBe(true);
          expect(sim.v >= 0 && sim.v <= 0.5 && speedOf(sim) < 40, `${key}=${limit}`).toBe(true);
        }
      }
  });

  it('never lets the board hang still', () => {
    for (const seed of SEEDS) expect(rideOut(holder(-1, 0), seed, tuning).mode).toBe('wipeout');
  });
});
