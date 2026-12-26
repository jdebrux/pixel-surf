#version 300 es
precision mediump float;
flat in vec3 vColour;
out vec4 colour;
void main() { colour = vec4(vColour, 1.0); }
