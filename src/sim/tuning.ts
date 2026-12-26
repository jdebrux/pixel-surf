/** Every number that shapes the feel. The tuning panel builds its sliders from this table. */
const SPEC = {
  waveHeight: [4.2, 2.5, 6, 0.1, 'Wave', 'Height (m)'],
  tubeLength: [3.6, 2, 7, 0.1, 'Wave', 'Tube length (m)'],
  peelSpeed: [7.2, 4, 11, 0.1, 'Wave', 'Peel speed (m/s)'],
  peelVariety: [0.26, 0, 0.6, 0.02, 'Wave', 'Fast and slow sections'],
  upflow: [3.6, 0, 6, 0.1, 'Wave', 'Water drawn up the face (m/s)'],
  gravity: [9.8, 5, 16, 0.1, 'Board', 'Gravity'],
  drag: [0.018, 0.005, 0.06, 0.001, 'Board', 'Drag'],
  grip: [7, 2, 16, 0.25, 'Board', 'Fin grip'],
  gripLimit: [34, 10, 60, 1, 'Board', 'Grip before sliding'],
  carveKeep: [0.8, 0.3, 1, 0.01, 'Board', 'Speed kept in turns'],
  trimKeep: [0.25, 0, 1, 0.01, 'Board', 'Drive from holding a line'],
  turnRate: [3.5, 1.5, 7, 0.1, 'Board', 'Turn rate (rad/s)'],
  turnWeight: [11, 3, 30, 0.5, 'Board', 'Turn response'],
  sag: [0.3, 0, 0.8, 0.02, 'Rider', 'Hands-off sink'],
  pumpReach: [0.6, 0, 0.9, 0.02, 'Rider', 'Pump strength (m)'],
  pop: [2.4, 0, 6, 0.1, 'Rider', 'Pop off the lip (m/s)'],
  airGravity: [7.6, 4, 12, 0.1, 'Rider', 'Gravity in the air'],
  forgiveness: [1.15, 0.4, 2.4, 0.05, 'Rider', 'Landing forgiveness (rad)'],
} as const satisfies Record<string, readonly [number, number, number, number, string, string]>;

export type TuningKey = keyof typeof SPEC;
export type Tuning = Record<TuningKey, number>;

export const TUNING_SPEC: Readonly<Record<TuningKey, readonly [number, number, number, number, string, string]>> = SPEC;
export const TUNING_KEYS = Object.keys(SPEC) as TuningKey[];

export const defaultTuning = (): Tuning => Object.fromEntries(TUNING_KEYS.map((k) => [k, SPEC[k][0]])) as Tuning;
