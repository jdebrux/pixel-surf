import type { Bot } from './bots.ts';
import { createSim, type Input, type Sim, stepSim } from './sim.ts';
import type { Tuning } from './tuning.ts';

export const RIDE_SECONDS = 60;

/** Rides one wave with a bot until it ends or the time runs out. */
export const rideOut = (bot: Bot, seed: number, tuning: Tuning, seconds = RIDE_SECONDS): Sim => {
  const sim = createSim(seed, tuning);
  const input: Input = { x: 0, y: 0, crouch: false };
  while (sim.mode !== 'wipeout' && sim.tick < seconds * 120) {
    bot(sim, input);
    stepSim(sim, input, tuning);
  }
  return sim;
};
