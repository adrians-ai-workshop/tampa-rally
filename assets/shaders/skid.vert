#include "common.glsl"
layout(location=0) in vec4 aP; out float a; void main(){ a=aP.w; gl_Position=VP*vec4(aP.xyz,1.); }
