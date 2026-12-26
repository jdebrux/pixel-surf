#version 300 es
precision highp float;
precision highp int;
uniform sampler2D slots, sky;
uniform vec3 palette[32];
uniform vec2 size;
uniform float skyScroll, shore;
uniform ivec2 leaf;
out vec4 colour;
int slotAt(ivec2 p) { return int(texelFetch(slots, clamp(p, ivec2(0), ivec2(size) - 1), 0).r * 255.0 + 0.5); }
float hash(ivec2 p) {
  uint h = uint(p.x) * 374761393u + uint(p.y) * 668265263u;
  h = (h ^ (h >> 13)) * 1274126177u;
  return float((h ^ (h >> 16)) >> 8) / 16777216.0;
}
float vn(vec2 p) {
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + ivec2(1, 0)), f.x), mix(hash(i + ivec2(0, 1)), hash(i + ivec2(1, 1)), f.x), f.y);
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float up = gl_FragCoord.y - 0.5;
  // Headland bushes slide past in front of the camera.
  float bx = float(p.x) + shore;
  float bush = 29.0 * smoothstep(0.60, 1.0, vn(vec2(bx * 0.0085, 3.0))) * (0.62 + 0.6 * vn(vec2(bx * 0.13, 7.0)));
  if (up < bush) {
    float g = vn(vec2(bx * 0.22, up * 0.24)) * 0.66 + vn(vec2(bx * 0.5, up * 0.5)) * 0.34 + (up / bush - 0.6) * 0.5;
    colour = vec4(palette[leaf.x + clamp(int(floor((g - 0.1) * 6.0)), 0, leaf.y - 1)], 1.0);
    return;
  }
  int here = slotAt(p);
  if (here == 0) {
    ivec2 s = ivec2(p.x + int(skyScroll), int(size.y) - 1 - p.y);
    colour = vec4(texelFetch(sky, min(s, textureSize(sky, 0) - 1), 0).rgb, 1.0);
    return;
  }
  // A pixel that matches no neighbour is noise. Folding it in keeps the water in clean clusters.
  int left = slotAt(p - ivec2(1, 0));
  if (left != 0 && here != left && here != slotAt(p + ivec2(1, 0)) && here != slotAt(p + ivec2(0, 1)) && here != slotAt(p - ivec2(0, 1))) here = left;
  colour = vec4(palette[here], 1.0);
}
