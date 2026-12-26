in vec4 vShape;
in float vS, vY;
uniform vec2 size;
uniform float ppm, scroll, time;
uniform int id;
out vec4 slot;
void main() {
  if (vY < 0.02) discard;
  float v = vShape.x, k = vShape.y, yh = vShape.z, H = vShape.w, j = v * 12.0;
  // Fixed to the world, not the screen, so texture stays on the water as the view moves.
  float x = floor(gl_FragCoord.x) + scroll, y = floor(size.y - gl_FragCoord.y);
  float beat = floor(time * 15.0) / 15.0;
  if (v < 0.2 && yh < 0.045 + 0.075 * vn(vec2(x * 0.08 + floor(y) * 4.7, y * 0.8), 19)) {
    float b = vn(vec2(x * 0.1 + floor(y * 0.9) * 3.1, y * 0.9 + beat * 6.0), 12);
    float c = vn(vec2(x * 0.04 + floor(y * 0.7) * 7.3, y * 0.7 + beat * 4.0), 11);
    slot = pick(near, 0.4 + (b - 0.5) * 0.43 + (c - 0.5) * 0.57);
    return;
  }
  float P = ppm / 1.1;
  float open = smoothstep(1.0, 0.25, k);
  float lift = pow(max(yh, 0.0), 1.4) * H;
  float arc = v * 3.23 * H;
  float climb = arc - beat * 2.6;
  float flow = vS + (0.42 + 0.5 * open) * lift;
  float n1 = vn(vec2(flow * P / 5.0, climb * P / mix(24.0, 13.0, open)), 41 + id);
  float n2 = vn(vec2(flow * P / 2.4, climb * P / 9.0), 42);
  float band = (yh * H - beat * 0.7) * P / 2.2;
  float n3 = vn(vec2(vS * P / 17.0 + floor(band) * 2.7, band), 43);
  float grit = vn(vec2(x / 1.6, y / 1.2 + beat * 9.0), 44);

  float white = smoothstep(2.82, 3.12, k + (n2 - 0.5) * 0.35);
  float early = smoothstep(1.0, 2.6, k);
  float lip = smoothstep(0.95, 1.75, k) * smoothstep(4.55, 5.9, j) * smoothstep(mix(8.6, 10.6, early), mix(7.0, 8.6, early), j);
  float sheet = smoothstep(1.7, 2.5, k) * smoothstep(5.6, 6.4, j) * smoothstep(9.6, 8.2, j);
  float curtain = smoothstep(1.8, 2.15, k) * smoothstep(5.0, 5.45, j) * smoothstep(9.4, 8.2, j) * (0.72 + 0.5 * n2);
  float lace = (1.0 - abs(fbm(vec2(flow * 1.25, climb * 0.62), 51) - 0.5) * 6.0)
             * smoothstep(0.75, 1.7, k) * smoothstep(3.6, 2.2, j) * smoothstep(0.6, 1.6, j) * 0.68;
  float rag = (1.0 - white * 0.7) * 1.2;
  float cover = max(max(white * 1.25, lip * 1.02), sheet)
              + (n2 - 0.5) * 0.62 * rag * (1.0 - 0.75 * smoothstep(2.0, 2.5, k)) + (grit - 0.5) * 0.34 * rag;
  cover = max(max(cover, lace + (n2 - 0.5) * 0.25), curtain);
  if (cover > 0.55) {
    float t;
    if (white > 0.5) {
      float tumble = y - beat * 10.0;
      float lump = fbm(vec2(x / 13.0 + 0.35 * vn(vec2(tumble * 0.21, x * 0.05), 66), tumble / 7.0), 61);
      float chip = vn(vec2(x / 4.2 + floor(tumble / 1.6) * 2.3, tumble / 1.6), 62);
      t = 0.5 + (lump - 0.5) * 2.3 + (chip - 0.5) * 0.7 + (yh - 0.4) * 0.6;
    } else {
      t = 0.6 + (n1 - 0.5) * 1.2 + (n2 - 0.5) * 0.65 + (cover - 0.8) * 0.4 - (j < 6.2 && k > 1.5 ? 0.22 : 0.0);
    }
    slot = pick(foam, t);
    return;
  }
  float inside = smoothstep(1.25, 2.2, k) * smoothstep(2.6, 4.0, j) * smoothstep(6.6, 5.6, j);
  float t = mix(0.64, 0.27, smoothstep(0.02, 0.5, yh)) + 0.4 * smoothstep(0.7, 1.02, yh) * (1.0 - inside) - 0.34 * inside;
  t = mix(t, 0.5 + 0.12 * (yh - 0.3), smoothstep(0.62, 0.1, k) * 0.65);
  t += ((n1 - 0.5) * mix(0.6, 0.26, open) + (n2 - 0.5) * mix(0.32, 0.18, open) + (n3 - 0.5) * mix(0.3, 0.66, open)) * 0.95;
  if (j > 9.0) t = 0.52 + (n3 - 0.5) * 0.48;
  slot = pick(face, t);
}
