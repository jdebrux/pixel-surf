#version 300 es
precision highp float;
layout(location = 0) in vec4 dot_;
uniform vec2 size;
uniform vec3 palette[32];
flat out vec3 vColour;
void main() {
  float depth = dot_.z;
  vec2 px = vec2(dot_.x + 0.5, size.y - dot_.y - 0.5);
  gl_Position = vec4((px / size * 2.0 - 1.0) * depth, (depth * 125.0 - 1200.0) / 115.0, depth);
  gl_PointSize = 1.0;
  vColour = palette[int(dot_.w)];
}
