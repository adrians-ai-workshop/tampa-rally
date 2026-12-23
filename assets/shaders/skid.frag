#include "common.glsl"
in float a; layout(location=0) out vec4 oC; void main(){ oC=vec4(vec3(.012,.012,.014)*a,a); }
