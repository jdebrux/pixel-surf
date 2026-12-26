import { clamp, fbm, noise } from '../sim/maths.ts';
import { type Look, pack } from './look.ts';

/** Paints the sky and islands once. They barely move, so the game never pays for them again. */
export const paintSky = (look: Look, width: number, rows: number, view: number): Uint32Array<ArrayBuffer> => {
  const px = new Uint32Array(width * rows);
  const sky = look.sky.map(pack);
  const rock = look.rock.map(pack);
  const squash = Math.min(1, rows / 62);
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < width; x++) {
      const f = y / rows;
      const streak = noise(x * 0.07 + Math.floor(y / 2) * 3.1, y * 0.5, 82) - 0.5;
      const cover = fbm(x * 0.016 + Math.floor(y / 3) * 0.21, y * 0.105, 81) + streak * 0.22;
      let c = sky[f < 0.45 ? 0 : 1];
      if (cover > 0.56) c = sky[2];
      if (cover > 0.62) c = sky[3];
      if (cover > 0.685) c = sky[4];
      const up = rows - y;
      const top = (12 + 48 * fbm(x * 0.017, 4, 83) ** 1.3 + 5 * (noise(x * 0.12, 2, 84) - 0.5)) * 0.8 * squash;
      if (up < top) {
        const lit = fbm(x * 0.05 - y * 0.03, y * 0.08, 85) + (up / top - 0.5) * 0.42;
        c = lit > 0.62 ? sky[4] : lit > 0.45 ? sky[3] : sky[2];
      }
      px[y * width + x] = c;
    }
  const island = (centre: number, reach: number, tall: number, seed: number): void => {
    for (let x = Math.max(0, Math.floor(centre - reach)); x < Math.min(width, centre + reach); x++) {
      const u = (x - centre) / reach;
      const top = squash * tall * Math.max(0, 1 - Math.abs(u)) ** 1.15 * (0.82 + 0.4 * fbm(x * 0.09, seed, 91));
      for (let d = 0; d < top && d < rows; d++) {
        const g = fbm(x * 0.1 + (u > 0 ? 1 : -1) * d * 0.06, d * 0.05, 92 + seed) + (u < 0 ? 0.14 : -0.12);
        px[(rows - 1 - d) * width + x] = rock[clamp(Math.floor((g - 0.22) * 8), 0, 4)];
      }
    }
  };
  island(view * 0.06, view * 0.17, 46, 1);
  island(view * 0.2, view * 0.1, 20, 2);
  island(view * 0.97, view * 0.14, 38, 3);
  island(view * 1.3, view * 0.1, 16, 4);
  return px;
};
