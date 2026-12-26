#version 300 es
precision highp float;
layout(location = 0) in vec3 position;
layout(location = 1) in vec4 shape;
uniform vec2 size;
uniform float centreY, focal, camX;
uniform vec4 eye;
out vec4 vShape;
out float vS, vY;
void main() {
  float dy = position.y - eye.x, dz = position.z - eye.y;
  float depth = -eye.z * dy - eye.w * dz;
  float up = eye.w * dy - eye.z * dz;
  vec2 px = vec2(size.x * 0.5 * depth + focal * (position.x - camX), (size.y - centreY) * depth + focal * up);
  gl_Position = vec4(px / size * 2.0 - depth, (depth * 125.0 - 1200.0) / 115.0, depth);
  vShape = shape;
  vS = position.x;
  vY = position.y;
}
