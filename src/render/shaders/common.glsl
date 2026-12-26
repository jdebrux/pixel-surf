#version 300 es
precision highp float;
precision highp int;
float hash(ivec2 p, int seed) {
  uint h = uint(p.x) * 374761393u + uint(p.y) * 668265263u + uint(seed) * 1274126177u;
  h = (h ^ (h >> 13)) * 1274126177u;
  return float((h ^ (h >> 16)) >> 8) / 16777216.0;
}
float vn(vec2 p, int seed) {
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i, seed), hash(i + ivec2(1, 0), seed), f.x),
             mix(hash(i + ivec2(0, 1), seed), hash(i + ivec2(1, 1), seed), f.x), f.y);
}
float fbm(vec2 p, int seed) {
  return (vn(p, seed) * 0.5 + vn(p * 2.03, seed + 17) * 0.25 + vn(p * 4.1209, seed + 34) * 0.125) / 0.875;
}
// Ramps: x is the first palette slot, y is how many steps it has.
uniform ivec2 far, near, face, foam;
vec4 pick(ivec2 ramp, float t) {
  int step = clamp(int(floor(t * float(ramp.y))), 0, ramp.y - 1);
  return vec4(float(ramp.x + step) / 255.0, 0.0, 0.0, 1.0);
}
