uniform vec2 size;
uniform float centreY, focal, camX, time, swell, pocket, tubeLength;
uniform vec4 eye;
uniform int lineSlot;
out vec4 slot;
void main() {
  float x = floor(gl_FragCoord.x), y = floor(size.y - gl_FragCoord.y);
  // Every pixel in a row is the same distance away, so each row can scroll in whole pixels.
  float down = (y + 0.5 - centreY) / focal;
  float fall = eye.z + down * eye.w;
  if (fall <= 0.0002) { slot = vec4(0.0); return; }
  float reach = eye.x / fall;
  float Z = eye.y - reach * (eye.w - down * eye.z);
  float ppm = focal / reach;
  float horizon = centreY - focal * eye.z / eye.w;
  float r0 = y - horizon, f = clamp(r0 / (size.y - horizon), 0.0, 1.0);
  if (r0 < 1.0) { slot = vec4(float(lineSlot) / 255.0, 0.0, 0.0, 1.0); return; }
  float xx = x + floor(camX * ppm);
  float X = xx / ppm;
  float drift = floor(time * 15.0) / 15.0;
  float span = size.y - horizon;
  float rr = 0.95 * r0 - 0.265 * r0 * r0 / span + drift * 5.0;
  float fine = r0 * 0.9 + drift * 7.0;
  float a = vn(vec2(xx * mix(0.032, 0.055, f) + floor(rr) * 7.3, rr), 11);
  float b = vn(vec2(xx * mix(0.082, 0.136, f) + floor(fine) * 3.1, fine), 12);
  float c = fbm(vec2(X * 0.12, Z * 0.2 + drift * 0.4), 13);
  float t = 0.5 + (a - 0.5) * 0.71 + (b - 0.5) * 0.36 + (c - 0.5) * 0.14;
  if (Z > 0.0) {
    float d = Z / swell;
    t -= 0.16 * smoothstep(3.2, 1.1, d);
    float behind = (X - pocket) / tubeLength;
    float amount = smoothstep(0.4, -1.2, behind) * smoothstep(7.0, 1.4, d) * 0.62;
    float lace = 1.0 - abs(fbm(vec2(X, Z * 0.75 + drift * 1.4), 31) - 0.5) * 4.6 + (b - 0.5) * 0.7;
    if (amount > 0.0 && lace * 0.62 + amount * 1.15 > 0.935) { slot = pick(foam, 0.35 + 0.55 * a + 0.25 * (lace - 0.5)); return; }
    slot = pick(near, t);
  } else {
    slot = pick(far, t + 0.1 * smoothstep(0.35, 0.0, f));
  }
}
