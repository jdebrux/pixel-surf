#version 300 es
precision highp float;
uniform sampler2D image;
uniform bool veiled;
in vec2 vAt;
out vec4 colour;
void main() {
  ivec2 p = ivec2(vAt);
  vec4 c = texelFetch(image, p, 0);
  // Behind the lip the rider shows through every other pixel, so the player never loses them.
  if (c.a < 0.5 || (veiled && ((p.x + p.y) & 1) == 0)) discard;
  colour = c;
}
