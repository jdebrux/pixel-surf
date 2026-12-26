import { describe, expect, it } from 'vitest';
import { aimCamera, createCamera, depthOf, fitCamera, followGoal, projectX, projectY } from '../src/render/camera.ts';
import { FLAT_EDGE } from '../src/sim/sim.ts';
import { heightAt, lipAt, phaseAt, profile, type Wave } from '../src/sim/wave.ts';

const SCREENS = [
  [1280, 720],
  [844, 390],
  [390, 844],
  [2560, 1080],
] as const;

describe('camera', () => {
  it('keeps the rider in the frame wherever they are on the wave', () => {
    const s = 100;
    for (const [w, h] of SCREENS) {
      const c = createCamera();
      fitCamera(c, w, h);
      for (let gap = -40; gap <= 40; gap += 2) {
        const wave: Wave = { seed: 1, height: 4.2, tubeLength: 3.6, shoulder: 0.32, taper: 6.5, z: 0, pocket: s + gap };
        const phase = phaseAt(s, wave);
        for (const v of [FLAT_EDGE, 0.2, lipAt(phase)]) {
          const y = profile(phase, v, 1) * heightAt(s, wave);
          const z = profile(phase, v, 0) * heightAt(s, wave);
          const depth = depthOf(y, z);
          aimCamera(c, followGoal(c, s, wave.pocket, depth));
          const where = `${w}x${h}, break ${gap} m ahead, v ${v.toFixed(2)}`;
          expect(Math.abs(projectX(c, s, depth) / c.width - 0.5), where).toBeLessThan(0.28);
          expect(projectY(c, y, z, depth), where).toBeLessThan(c.height - 8);
        }
      }
    }
  });
});
