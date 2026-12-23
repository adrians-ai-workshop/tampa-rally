// Depth-only: shadow cascades and the low-res prepass. ALPHA adds the foliage cut-out.
#include "scene.glsl"
layout(location=0) in vec3 aP; layout(location=3) in vec2 aUV;
uniform int uBase; uniform mat4 uVP; out vec2 vUV; out vec3 vP;
void main(){ Draw d=draws[uBase+gl_DrawID]; Mat m=mats[d.mat]; Inst q=inst[gl_BaseInstance+gl_InstanceID]; vec4 h=vec4(aP,1.); vP=vec3(dot(q.r0,h),dot(q.r1,h),dot(q.r2,h)); vUV=aUV*m.rep.xy; gl_Position=uVP*vec4(vP,1.);
#ifdef PANCAKE
  gl_Position.z=max(gl_Position.z,0.);
#endif
}
