#version 300 es
precision highp float;
uniform vec2 size;
uniform vec4 box;
uniform float depth;
out vec2 vAt;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 px = vec2(box.x + c.x * box.z, size.y - box.y - c.y * box.w);
  vAt = c * box.zw;
  gl_Position = vec4((px / size * 2.0 - 1.0) * depth, (depth * 125.0 - 1200.0) / 115.0, depth);
}
