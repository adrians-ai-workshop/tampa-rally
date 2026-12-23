#include "common.glsl"
out vec3 vP; uniform vec4 uRect; void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1); vP=vec3(uRect.x+q.x*uRect.z,0.,uRect.y+q.y*uRect.w); gl_Position=VP*vec4(vP,1.); }
