import { clamp, lerp } from '../sim/maths.ts';

const EYE_Y = 6.6;
const EYE_Z = 25;
const PITCH = 0.163;
export const FOCAL = 301;
const SIN = Math.sin(PITCH);
const COS = Math.cos(PITCH);
/** Art pixels per metre where the ridden wave stands. */
export const WAVE_PPM = FOCAL / (COS * EYE_Z + SIN * EYE_Y);

export interface Camera {
  width: number;
  height: number;
  /** Screen row of the view axis. */
  centreY: number;
  /** Whole art pixels scrolled at the wave. The rest goes to the final blit, so motion is smooth but pixels stay locked. */
  scroll: number;
  remainder: number;
  x: number;
}

export const createCamera = (): Camera => ({ width: 320, height: 180, centreY: 90, scroll: 0, remainder: 0, x: 0 });

export const horizonRow = (c: Camera): number => c.centreY - FOCAL * Math.tan(PITCH);

/** Picks a whole-number pixel scale, so every art pixel is the same size on screen. */
export const fitCamera = (c: Camera, deviceWidth: number, deviceHeight: number): number => {
  const scale = Math.max(1, Math.min(Math.round(deviceHeight / 180), Math.floor(deviceWidth / 236)));
  c.width = Math.ceil(deviceWidth / scale);
  c.height = Math.ceil(deviceHeight / scale);
  c.centreY = Math.round(clamp(c.height * 0.5, 84, c.height - 82));
  return scale;
};

/** Where the camera wants to be: partly on the break, but the rider MUST stay well inside the frame. */
export const followGoal = (c: Camera, rider: number, pocket: number, depth: number): number => {
  const reach = (c.width * 0.27 * depth) / FOCAL;
  return clamp(lerp(rider, pocket + 4, 0.3) + 2.6, rider - reach, rider + reach);
};

export const aimCamera = (c: Camera, x: number): void => {
  const px = x * WAVE_PPM;
  c.scroll = Math.floor(px);
  c.remainder = px - c.scroll;
  c.x = c.scroll / WAVE_PPM;
};

export const depthOf = (y: number, z: number): number => -SIN * (y - EYE_Y) - COS * (z - EYE_Z);
export const projectX = (c: Camera, x: number, depth: number): number => c.width / 2 + (FOCAL * (x - c.x)) / depth;
export const projectY = (c: Camera, y: number, z: number, depth: number): number =>
  c.centreY - (FOCAL * (COS * (y - EYE_Y) - SIN * (z - EYE_Z))) / depth;

export const EYE = { y: EYE_Y, z: EYE_Z, sin: SIN, cos: COS };
