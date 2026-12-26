import './style.css';
import { createControls } from '../input/input.ts';
import { COAST } from '../render/look.ts';
import { createRenderer } from '../render/renderer.ts';
import { type Bot, carver, handsOff } from '../sim/bots.ts';
import { createSim, type Ending, type Input, type Sim, STEP, speedOf, stepSim } from '../sim/sim.ts';
import { buildPanel, loadTuning } from './panel.ts';

const find = <T extends HTMLElement>(id: string): T => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id}`);
  return found as T;
};

const ENDINGS: Record<Ending, string> = {
  '': '',
  caught: 'The white water caught you',
  pitched: 'The lip threw you',
  landing: 'You landed off line',
  'left behind': 'You ran out of speed',
  'off the shoulder': 'You outran the wave',
};
const RESTART_AFTER = 1.3;
const LONGEST_FRAME = 0.1;

const start = (): void => {
  const canvas = find<HTMLCanvasElement>('game');
  const speed = find('speed');
  const message = find('message');
  const query = new URLSearchParams(location.search);
  const tuning = loadTuning();
  const renderer = createRenderer(canvas, COAST);
  const controls = createControls(canvas);
  const makeBot = (): Bot | null => (query.get('bot') === 'carver' ? carver() : query.get('bot') === 'none' ? handsOff() : null);
  let bot = makeBot();
  const input: Input = { x: 0, y: 0, crouch: false };
  // Real rides differ each time. A seed in the address repeats one exactly.
  let seed = Number(query.get('seed')) || (Date.now() % 100000) + 1;
  let sim: Sim = createSim(seed, tuning);
  let before: Sim = structuredClone(sim);
  let owed = 0;
  let last = 0;
  let touched = bot !== null;
  if (touched) message.textContent = '';
  else if (matchMedia('(pointer: coarse)').matches)
    message.textContent = 'Drag on the left to steer. Hold the right side to crouch, let go in a turn for speed.';
  // Read by the frame-time test.
  const stats = { frames: 0, work: [] as number[], rides: 1, seconds: 0, mode: sim.mode as string };
  Object.assign(window, { surf: stats });

  const restart = (): void => {
    if (!query.has('seed')) seed++;
    sim = createSim(seed, tuning);
    before = structuredClone(sim);
    bot = makeBot();
    owed = 0;
    stats.rides++;
    renderer.reset(sim);
    message.textContent = '';
  };
  controls.onRestart(restart);
  buildPanel(find('sliders'), tuning);

  const remember = (): void => {
    before.s = sim.s;
    before.v = sim.v;
    before.air = sim.air;
    before.heading = sim.heading;
    before.wave.pocket = sim.wave.pocket;
  };

  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    const began = performance.now();
    const dt = Math.min(LONGEST_FRAME, last ? (now - last) / 1000 : STEP);
    last = now;
    if (!bot) controls.read(input);
    if (!touched && (input.x || input.y || input.crouch)) {
      touched = true;
      message.textContent = '';
    }
    // The first wave waits for the player, so nobody loses it while reading.
    if (touched) {
      owed += dt;
      while (owed >= STEP) {
        remember();
        if (bot) bot(sim, input);
        const riding = sim.mode !== 'wipeout';
        stepSim(sim, input, tuning);
        if (riding && sim.mode === 'wipeout') message.textContent = `${ENDINGS[sim.ending]}. ${(sim.tick * STEP).toFixed(0)} seconds.`;
        owed -= STEP;
      }
      if (sim.mode === 'wipeout' && sim.overFor > RESTART_AFTER) restart();
    }
    renderer.draw(before, sim, owed / STEP, dt);
    speed.textContent = `${Math.round(speedOf(sim) * 3.6)} km/h`;
    stats.frames++;
    stats.seconds = sim.tick * STEP;
    stats.mode = sim.mode;
    stats.work[stats.frames % 600] = performance.now() - began;
  };

  renderer.resize();
  renderer.reset(sim);
  new ResizeObserver(renderer.resize).observe(canvas);
  document.addEventListener('visibilitychange', () => {
    last = 0;
  });
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    message.textContent = 'Graphics were interrupted. Reloading.';
  });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  requestAnimationFrame(frame);
};

try {
  start();
} catch (error) {
  find('message').textContent = error instanceof Error ? error.message : 'The game could not start.';
  throw error;
}
