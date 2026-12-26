import { clamp, lerp, noise } from './maths.ts';
import { faceShare, type Input, lead, type Sim } from './sim.ts';

/** A bot reads the ride and fills in the input. Bots MUST NOT write to the sim. */
export type Bot = (r: Sim, out: Input) => void;

export const handsOff = (): Bot => (_r, out) => {
  out.x = 0;
  out.y = 0;
  out.crouch = false;
};

/** Holds one direction for the whole ride. */
export const holder =
  (x: number, y: number): Bot =>
  (_r, out) => {
    out.x = x;
    out.y = y;
    out.crouch = false;
  };

/** Taps crouch as fast as it can and never steers. */
export const masher = (): Bot => (r, out) => {
  out.x = 1;
  out.y = 0;
  out.crouch = Math.floor(r.tick / 8) % 2 === 0;
};

/** Points somewhere new at random a few times a second. */
export const flailer =
  (seed: number): Bot =>
  (r, out) => {
    const beat = Math.floor(r.tick / 40);
    const a = noise(beat * 1.37, 0.5, seed) * Math.PI * 2;
    out.x = Math.cos(a);
    out.y = Math.sin(a);
    out.crouch = noise(beat * 2.11, 9.5, seed) > 0.5;
  };

/** Links bottom and top turns, and cuts back when it outruns the pocket. `foresight` is how many seconds ahead it judges its height. */
export const carver = (pump = true, foresight = 0): Bot => {
  let climbing = false;
  let cutting = false;
  return (r, out) => {
    const at = faceShare(r) + (r.va * foresight) / 7;
    const ahead = lead(r);
    // Short, shallow turns when the break is close; big ones when there is room.
    const room = clamp((ahead - 0.35) / 0.9);
    if (at < 0.22) climbing = true;
    if (at > lerp(0.5, 0.74, room)) climbing = false;
    if (ahead > 2.7) cutting = true;
    if (ahead < 1.4) cutting = false;
    if (r.mode === 'air') {
      out.x = 0.8;
      out.y = -0.6;
    } else {
      out.x = cutting ? -0.5 : 1;
      out.y = (climbing ? 1 : -1) * (cutting ? 0.75 : lerp(0.5, 0.95, room));
    }
    // Low through the drop, tall through the bottom turn.
    out.crouch = pump && !(climbing && at < 0.55 && r.load > 1.1);
  };
};

/** Human limits: late reactions that the rider allows for, and only the eight directions a keyboard has. */
export const human = (delay = 0.22): Bot => {
  const skill = carver(true, delay);
  const ticks = Math.round(delay * 120);
  const queue: Input[] = [];
  return (r, out) => {
    const seen: Input = { x: 0, y: 0, crouch: false };
    skill(r, seen);
    queue.push(seen);
    const act = queue.length > ticks ? queue.shift() : undefined;
    out.x = act ? Math.sign(Math.round(act.x)) : 0;
    out.y = act ? Math.sign(Math.round(act.y)) : 0;
    out.crouch = act?.crouch ?? false;
  };
};
