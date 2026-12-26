import type { Mat3 } from 'ply2d';
import { clamp, lerp, noise, smooth, wrap } from '../sim/maths.ts';
import { faceShare, type Sim, speedOf } from '../sim/sim.ts';
import type { Wave } from '../sim/wave.ts';
import { aimCamera, createCamera, depthOf, EYE, FOCAL, fitCamera, followGoal, horizonRow, projectX, projectY, WAVE_PPM } from './camera.ts';
import { createProgram, createTexture, type GL, type Program } from './gl.ts';
import { buildPalette, type Look } from './look.ts';
import { buildWaveMesh, createWaveMesh, MESH_STRIDE } from './mesh.ts';
import { createRider, GRAB_POSE, POSE_COUNT, poseFor } from './rider.ts';
import common from './shaders/common.glsl?raw';
import composeFrag from './shaders/compose.frag?raw';
import dotsFrag from './shaders/dots.frag?raw';
import dotsVert from './shaders/dots.vert?raw';
import presentFrag from './shaders/present.frag?raw';
import quadVert from './shaders/quad.vert?raw';
import seaFrag from './shaders/sea.frag?raw';
import spriteFrag from './shaders/sprite.frag?raw';
import spriteVert from './shaders/sprite.vert?raw';
import waveFrag from './shaders/wave.frag?raw';
import waveVert from './shaders/wave.vert?raw';
import { paintSky } from './sky.ts';
import { createSpray, DOT_FLOATS, surfacePoint } from './spray.ts';

/** The surfer is drawn a little larger than life, or the wide view loses them. */
const RIDER_SCALE = 1.3;
const SKY_SPARE = 260;
const FAR_DEPTH = 45;

export interface Renderer {
  resize: () => void;
  /** Forgets spray and camera drift, ready for a new wave. */
  reset: (sim: Sim) => void;
  draw: (before: Sim, now: Sim, blend: number, dt: number) => void;
}

export const createRenderer = (canvas: HTMLCanvasElement, look: Look): Renderer => {
  const context = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!context) throw new Error('This game needs WebGL2, which this browser does not offer.');
  const gl: GL = context;
  const palette = buildPalette(look);
  const camera = createCamera();
  const spray = createSpray();
  const rider = createRider(look, WAVE_PPM * RIDER_SCALE);
  const riderPixels = new Uint8Array(rider.stage.buf32.buffer as ArrayBuffer);

  const programs = {
    sea: createProgram(gl, quadVert, common + seaFrag),
    wave: createProgram(gl, waveVert, common + waveFrag),
    compose: createProgram(gl, quadVert, composeFrag),
    dots: createProgram(gl, dotsVert, dotsFrag),
    sprite: createProgram(gl, spriteVert, spriteFrag),
    present: createProgram(gl, quadVert, presentFrag),
  };
  const setRamps = (p: Program): void => {
    gl.useProgram(p.handle);
    for (const name of ['far', 'near', 'face', 'foam'] as const) gl.uniform2i(p.at(name), palette.start[name], palette.size[name]);
    gl.uniform4f(p.at('eye'), EYE.y, EYE.z, EYE.sin, EYE.cos);
    gl.uniform1f(p.at('focal'), FOCAL);
  };
  setRamps(programs.sea);
  gl.uniform1i(programs.sea.at('lineSlot'), palette.start.line);
  setRamps(programs.wave);
  gl.useProgram(programs.compose.handle);
  gl.uniform3fv(programs.compose.at('palette'), palette.colours);
  gl.uniform1i(programs.compose.at('slots'), 0);
  gl.uniform1i(programs.compose.at('sky'), 1);
  gl.uniform2i(programs.compose.at('leaf'), palette.start.leaf, palette.size.leaf);
  gl.useProgram(programs.dots.handle);
  gl.uniform3fv(programs.dots.at('palette'), palette.colours);

  const empty = gl.createVertexArray();
  const dotArray = gl.createVertexArray();
  const dotBuffer = gl.createBuffer();
  gl.bindVertexArray(dotArray);
  gl.bindBuffer(gl.ARRAY_BUFFER, dotBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, spray.dots.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, DOT_FLOATS, gl.FLOAT, false, 0, 0);
  const riderTexture = createTexture(gl, rider.size, rider.size);

  let scale = 1;
  let slots: WebGLTexture | null = null;
  let picture: WebGLTexture | null = null;
  let sky: WebGLTexture | null = null;
  let depth: WebGLRenderbuffer | null = null;
  const slotTarget = gl.createFramebuffer();
  const pictureTarget = gl.createFramebuffer();
  const makeSurface = (metres: number) => {
    const mesh = createWaveMesh(metres);
    const vao = gl.createVertexArray();
    const vertices = gl.createBuffer();
    const indices = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.data.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, MESH_STRIDE * 4, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, MESH_STRIDE * 4, 12);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { mesh, vao, vertices, indices };
  };
  type Surface = ReturnType<typeof makeSurface>;
  let mainSurface: Surface | null = null;
  let farSurface: Surface | null = null;
  const dropSurface = (s: Surface | null): void => {
    if (!s) return;
    gl.deleteVertexArray(s.vao);
    gl.deleteBuffer(s.vertices);
    gl.deleteBuffer(s.indices);
  };
  const farWave: Wave = { seed: 21, height: 2.7, tubeLength: 3.6, shoulder: 0.4, taper: 6, z: -19, pocket: 11 };
  const here = new Float64Array(4);
  const ahead = new Float64Array(4);
  const above = new Float64Array(4);
  const facing: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  let time = 0;
  let cameraX = 0;
  let owed = 0;
  let railOwed = 0;
  let wakeOwed = 0;
  let baked = 0;
  let burst = false;

  const resize = (): void => {
    const ratio = Math.min(devicePixelRatio || 1, 3);
    const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    if (canvas.width === width && canvas.height === height && slots) return;
    canvas.width = width;
    canvas.height = height;
    scale = fitCamera(camera, width, height);
    // One spare column, so the final blit can slide by part of an art pixel.
    const w = camera.width + 1;
    const h = camera.height;
    camera.width = w;
    for (const t of [slots, picture, sky]) gl.deleteTexture(t);
    gl.deleteRenderbuffer(depth);
    slots = createTexture(gl, w, h);
    picture = createTexture(gl, w, h);
    depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    for (const [target, texture] of [
      [slotTarget, slots],
      [pictureTarget, picture],
    ] as const) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    }
    const rows = Math.ceil(horizonRow(camera)) + 1;
    const pixels = paintSky(look, w + SKY_SPARE, rows, w);
    sky = createTexture(gl, w + SKY_SPARE, rows, new Uint8Array(pixels.buffer));
    dropSurface(mainSurface);
    dropSurface(farSurface);
    mainSurface = makeSurface(w / WAVE_PPM + 12);
    farSurface = makeSurface((w * FAR_DEPTH) / FOCAL + 12);
  };

  const drawSurface = (s: Surface, w: Wave, id: number): void => {
    const at = camera.x;
    const reach = (camera.width / 2 / FOCAL) * depthOf(0, w.z) + 4;
    buildWaveMesh(s.mesh, w, at - reach, at + reach, time);
    gl.bindVertexArray(s.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, s.vertices);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.mesh.data, 0, s.mesh.used);
    const p = programs.wave;
    const ppm = FOCAL / depthOf(1, w.z);
    gl.uniform1f(p.at('ppm'), ppm);
    gl.uniform1f(p.at('scroll'), Math.round(at * ppm));
    gl.uniform1i(p.at('id'), id);
    gl.drawElements(gl.TRIANGLES, s.mesh.indexCount, gl.UNSIGNED_SHORT, 0);
  };

  /** Turns the board's place on the face into a rotation. The body stays closer to upright than the water does. */
  const face = (heading: number, turn: number, upright: number): void => {
    const sx = ahead[0] - here[0],
      sy = ahead[1] - here[1],
      sz = ahead[2] - here[2];
    const ux = above[0] - here[0],
      uy = above[1] - here[1],
      uz = above[2] - here[2];
    const sl = Math.hypot(sx, sy, sz) || 1,
      ul = Math.hypot(ux, uy, uz) || 1;
    const c = Math.cos(heading),
      n = Math.sin(heading);
    let dx = (c * sx) / sl + (n * ux) / ul,
      dy = (c * sy) / sl + (n * uy) / ul,
      dz = (c * sz) / sl + (n * uz) / ul;
    // Water normal, then eased towards straight up and leaned into the turn.
    let nx = (sy * uz - sz * uy) / (sl * ul),
      ny = (sz * ux - sx * uz) / (sl * ul),
      nz = (sx * uy - sy * ux) / (sl * ul);
    const lx = ny * dz - nz * dy,
      ly = nz * dx - nx * dz,
      lz = nx * dy - ny * dx;
    const lean = clamp(turn * 0.17, -0.6, 0.6);
    nx = nx * (1 - upright) + lx * lean;
    ny = ny * (1 - upright) + upright + ly * lean;
    nz = nz * (1 - upright) + lz * lean;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl;
    ny /= nl;
    nz /= nl;
    const along = dx * nx + dy * ny + dz * nz;
    dx -= nx * along;
    dy -= ny * along;
    dz -= nz * along;
    const dl = Math.hypot(dx, dy, dz) || 1;
    dx /= dl;
    dy /= dl;
    dz /= dl;
    // ply2d puts depth second and height third.
    facing[0] = dx;
    facing[3] = dz;
    facing[6] = dy;
    facing[2] = nx;
    facing[5] = nz;
    facing[8] = ny;
    facing[1] = nz * dy - ny * dz;
    facing[4] = ny * dx - nx * dy;
    facing[7] = nx * dz - nz * dx;
  };

  const emit = (sim: Sim, dt: number): void => {
    const w = sim.wave;
    owed = Math.min(60, owed + dt * 520);
    for (; owed >= 1; owed--) {
      const s = w.pocket + w.tubeLength * (0.5 - Math.random() * 2.9);
      surfacePoint(w, s, (6.2 + Math.random() * 2.2) / 12, here);
      if (here[3] < 1.05) continue;
      const lift = Math.random() ** 2;
      spray.throwDrop(
        here[0],
        here[1],
        here[2],
        -1.5 + Math.random() * 2,
        0.6 + lift * 4.4,
        -1.6 - Math.random() * 2.4,
        0.35 + lift * 0.75,
      );
      // Where the falling lip lands, water bursts back up.
      if (here[3] > 2.3 && Math.random() < 0.55) {
        const h = w.height;
        spray.throwDrop(
          here[0],
          h * 0.12,
          h * (0.9 + Math.random() * 0.4),
          1.4 + Math.random() * 2.6,
          1.5 + Math.random() * 4.6,
          0.5 + Math.random() * 1.5,
          0.4 + Math.random() * 0.5,
          true,
        );
      }
    }
    if (sim.mode !== 'ride') return;
    const speed = speedOf(sim);
    const c = Math.cos(sim.heading),
      n = Math.sin(sim.heading);
    const tail = 0.85 * RIDER_SCALE;
    // Metres per unit of face, measured here because the trough is far more stretched than the wall.
    surfacePoint(w, sim.s, sim.v, here);
    surfacePoint(w, sim.s, sim.v + 0.012, above);
    const stretch = Math.max(4, Math.hypot(above[1] - here[1], above[2] - here[2]) / 0.012);
    const tailV = Math.max(0.03, sim.v - (n * tail) / stretch);
    surfacePoint(w, sim.s - c * tail, tailV, here);
    const side = -Math.sign(sim.turn);
    const force = smooth(0.8, 3, Math.abs(sim.turn)) * smooth(3, 10, speed) * smooth(0.6, 2.6, sim.load + faceShare(sim));
    railOwed = Math.min(90, railOwed + dt * (30 + 900 * force));
    for (; railOwed >= 1; railOwed--) {
      const r = Math.random(),
        out = side * (1 + 5 * r) * (0.3 + force);
      const back = -0.12 * speed * Math.random();
      spray.throwDrop(
        here[0],
        here[1] + 0.1,
        here[2] + 0.2,
        sim.vs * 0.55 + c * back - n * out + (Math.random() - 0.5),
        0.8 + n * back + Math.max(-0.5, c * out) + force * 4.2 * Math.random(),
        0.6 + Math.random() * 1.8 * (0.4 + force),
        0.25 + 0.6 * Math.random() * (0.5 + force),
        side > 0,
      );
    }
    wakeOwed = Math.min(20, wakeOwed + dt * (70 + 90 * force));
    for (; wakeOwed >= 1; wakeOwed--)
      spray.layFoam(
        sim.s - c * tail * (0.35 + Math.random() * 0.75),
        Math.max(0.03, tailV + ((Math.random() - 0.5) * (0.5 + 1.1 * force)) / stretch),
        0.7 + Math.random() * (1 + force),
      );
  };

  const splash = (sim: Sim): void => {
    surfacePoint(sim.wave, sim.s, sim.v, here);
    for (let i = 0; i < 260; i++) {
      const a = Math.random() * Math.PI * 2,
        r = Math.random() ** 0.6 * 5;
      spray.throwDrop(
        here[0],
        here[1] + 0.3,
        here[2] + 0.4,
        sim.vs * 0.5 + Math.cos(a) * r,
        1.5 + Math.random() * 6.5,
        Math.sin(a) * r * 0.5 + 1,
        0.4 + Math.random() * 0.9,
        i % 2 === 0,
      );
    }
  };

  const drawDots = (from: number, count: number): void => {
    if (count <= 0) return;
    gl.useProgram(programs.dots.handle);
    gl.uniform2f(programs.dots.at('size'), camera.width, camera.height);
    gl.bindVertexArray(dotArray);
    gl.drawArrays(gl.POINTS, from, count);
  };

  const riderDepth = (wave: Wave, s: number, v: number): number => {
    surfacePoint(wave, s, v, here);
    return depthOf(here[1], here[2]);
  };

  return {
    resize,
    reset: (sim) => {
      spray.clear();
      cameraX = followGoal(camera, sim.s, sim.wave.pocket, riderDepth(sim.wave, sim.s, sim.v));
      burst = false;
    },
    draw: (before, now, mix, dt) => {
      if (!slots || !mainSurface || !farSurface) return;
      if (baked < POSE_COUNT) rider.prepare(baked++);
      time += dt;
      const s = lerp(before.s, now.s, mix);
      const v = lerp(before.v, now.v, mix);
      const air = lerp(before.air, now.air, mix);
      const heading = before.heading + wrap(now.heading - before.heading) * mix;
      const pocketNow = now.wave.pocket;
      const wave = now.wave;
      wave.pocket = lerp(before.wave.pocket, pocketNow, mix);

      cameraX += (followGoal(camera, s, wave.pocket, riderDepth(wave, s, v)) - cameraX) * (1 - Math.exp(-dt * 7));
      aimCamera(camera, cameraX);
      emit(now, dt);
      if (now.mode === 'wipeout' && !burst) splash(now);
      burst = now.mode === 'wipeout';
      spray.update(dt, wave);
      spray.place(camera, palette.start.foam, palette.size.foam, wave);
      farWave.pocket = wave.pocket + 24 + 8 * (noise(time * 0.05, 1, 5) - 0.5);

      const w = camera.width,
        h = camera.height;
      gl.viewport(0, 0, w, h);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, slotTarget);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      const seaP = programs.sea;
      gl.useProgram(seaP.handle);
      gl.uniform2f(seaP.at('size'), w, h);
      gl.uniform1f(seaP.at('centreY'), camera.centreY);
      gl.uniform1f(seaP.at('camX'), camera.x);
      gl.uniform1f(seaP.at('time'), time);
      gl.uniform1f(seaP.at('swell'), wave.height);
      gl.uniform1f(seaP.at('pocket'), wave.pocket);
      gl.uniform1f(seaP.at('tubeLength'), wave.tubeLength);
      gl.bindVertexArray(empty);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      const waveP = programs.wave;
      gl.useProgram(waveP.handle);
      gl.uniform2f(waveP.at('size'), w, h);
      gl.uniform1f(waveP.at('centreY'), camera.centreY);
      gl.uniform1f(waveP.at('camX'), camera.x);
      gl.uniform1f(waveP.at('time'), time);
      drawSurface(farSurface, farWave, 0);
      drawSurface(mainSurface, wave, 1);

      gl.bindFramebuffer(gl.FRAMEBUFFER, pictureTarget);
      gl.disable(gl.DEPTH_TEST);
      const composeP = programs.compose;
      gl.useProgram(composeP.handle);
      gl.uniform2f(composeP.at('size'), w, h);
      gl.uniform1f(composeP.at('skyScroll'), clamp(Math.floor(camera.scroll * 0.03), 0, SKY_SPARE - 1));
      gl.uniform1f(composeP.at('shore'), Math.floor(camera.scroll * 1.7) + 60);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, sky);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, slots);
      gl.bindVertexArray(empty);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.bindBuffer(gl.ARRAY_BUFFER, dotBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, spray.dots, 0, spray.total * DOT_FLOATS);
      drawDots(0, spray.behind);

      if (now.mode !== 'wipeout' || now.overFor < 0.5) {
        surfacePoint(wave, s, v, here);
        surfacePoint(wave, s + 0.25, v, ahead);
        surfacePoint(wave, s, v + 0.012, above);
        const tumble = now.mode === 'wipeout' ? now.overFor : 0;
        const inAir = now.mode === 'air';
        face(heading - tumble * 9, inAir ? now.turn * 0.4 : now.turn, inAir ? 0.8 : 0.62);
        rider.draw(inAir && now.air > 0.35 ? GRAB_POSE : poseFor(now.crouch), facing);
        const y = here[1] + air - tumble * 1.4,
          z = here[2] + (inAir ? 0.4 : 0);
        const far = depthOf(y, z);
        const left = Math.round(projectX(camera, s, far) - rider.footX);
        const top = Math.round(projectY(camera, y, z, far) - rider.footY);
        gl.bindTexture(gl.TEXTURE_2D, riderTexture);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, rider.size, rider.size, gl.RGBA, gl.UNSIGNED_BYTE, riderPixels);
        const sprite = programs.sprite;
        gl.useProgram(sprite.handle);
        gl.uniform2f(sprite.at('size'), w, h);
        gl.uniform4f(sprite.at('box'), left, top, rider.size, rider.size);
        gl.uniform1f(sprite.at('depth'), far - 1.3);
        gl.bindVertexArray(empty);
        gl.uniform1i(sprite.at('veiled'), 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.depthFunc(gl.GREATER);
        gl.uniform1i(sprite.at('veiled'), 1);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.depthFunc(gl.LEQUAL);
      }
      drawDots(spray.behind, spray.total - spray.behind);
      gl.depthMask(true);
      gl.disable(gl.DEPTH_TEST);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      const present = programs.present;
      gl.useProgram(present.handle);
      gl.uniform1f(present.at('scale'), scale);
      gl.uniform2f(present.at('shift'), Math.floor(camera.remainder * scale), 0);
      gl.bindTexture(gl.TEXTURE_2D, picture);
      gl.bindVertexArray(empty);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      wave.pocket = pocketNow;
    },
  };
};
