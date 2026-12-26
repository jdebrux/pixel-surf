import { describe, expect, it } from 'vitest';
import { createCamera, depthOf, projectX, projectY } from '../src/render/camera.ts';
import { buildWaveMesh, createWaveMesh, MESH_STRIDE } from '../src/render/mesh.ts';
import { heightAt, lipAt, peelAt, phaseAt, profile, type Wave } from '../src/sim/wave.ts';

const wave: Wave = { seed: 3, height: 4.2, tubeLength: 3.6, shoulder: 0.32, taper: 6.5, z: 0, pocket: 0 };

describe('wave shape', () => {
  it('runs from white water, through the tube, to an open shoulder', () => {
    expect(phaseAt(-15, wave)).toBe(4);
    expect(phaseAt(-3, wave)).toBeGreaterThan(2.4);
    expect(phaseAt(0, wave)).toBeGreaterThan(1.1);
    expect(phaseAt(0, wave)).toBeLessThan(1.8);
    expect(phaseAt(25, wave)).toBeLessThan(0.1);
  });

  it('has no jumps along the crest or up the face', () => {
    for (let s = -20; s < 30; s += 0.05) {
      expect(Math.abs(phaseAt(s + 0.05, wave) - phaseAt(s, wave))).toBeLessThan(0.15);
      expect(Math.abs(heightAt(s + 0.05, wave) - heightAt(s, wave))).toBeLessThan(0.1);
    }
    for (let k = 0; k <= 4; k += 0.25)
      for (let v = 0; v < 0.99; v += 0.002)
        for (const axis of [0, 1] as const) expect(Math.abs(profile(k, v + 0.0002, axis) - profile(k, v, axis))).toBeLessThan(0.006);
  });

  it('only throws the lip forward once it breaks', () => {
    const tip = (k: number) => profile(k, 6.5 / 12, 0);
    expect(tip(0)).toBeLessThan(0.05);
    expect(tip(3)).toBeGreaterThan(0.9);
    expect(lipAt(3)).toBeLessThan(lipAt(0));
  });

  it('peels at a speed that varies by place but never reverses', () => {
    const speeds = Array.from({ length: 400 }, (_, i) => peelAt(i * 2, 7.2, 0.26, 5));
    expect(Math.min(...speeds)).toBeGreaterThan(4);
    expect(Math.max(...speeds) - Math.min(...speeds)).toBeGreaterThan(1.5);
  });
});

describe('picture and physics', () => {
  it('draw and ride exactly the same surface', () => {
    const mesh = createWaveMesh(40);
    buildWaveMesh(mesh, wave, -8, 24, 0);
    let checked = 0;
    for (let o = 0; o < mesh.used; o += MESH_STRIDE) {
      const [s, y, z, v, k] = mesh.data.subarray(o, o + 5);
      // White water adds foam lumps on top, and nobody rides there.
      if (k > 2.85) continue;
      const height = heightAt(s, wave);
      expect(Math.abs(y - profile(phaseAt(s, wave), v, 1) * height)).toBeLessThan(0.002);
      expect(Math.abs(z - profile(phaseAt(s, wave), v, 0) * height)).toBeLessThan(0.002);
      checked++;
    }
    expect(checked).toBeGreaterThan(3000);
  });

  it('keeps the wave inside a normal frame', () => {
    const camera = createCamera();
    const crest = depthOf(4.2, 0);
    const trough = depthOf(0, 5.6);
    expect(projectY(camera, 4.2, 0, crest)).toBeGreaterThan(40);
    expect(projectY(camera, 0, 5.6, trough)).toBeLessThan(150);
    expect(projectX(camera, 0, crest)).toBe(160);
  });
});
