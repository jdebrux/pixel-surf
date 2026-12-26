#version 300 es
precision highp float;
uniform sampler2D image;
uniform vec2 shift;
uniform float scale;
out vec4 colour;
void main() {
  ivec2 p = ivec2(floor((gl_FragCoord.xy + shift) / scale));
  colour = texelFetch(image, min(p, textureSize(image, 0) - 1), 0);
}
