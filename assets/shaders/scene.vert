#include "scene.glsl"
layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aC; layout(location=3) in vec2 aUV; layout(location=4) in vec4 aX;
uniform int uBase;
out vec3 vP; out vec3 vN; out vec4 vC; out vec2 vUV; out vec4 vX; out vec3 vO; flat out int vD; flat out vec2 vI;
#ifdef VELOCITY
out vec4 vCur, vPrv;
#endif
void sway(inout vec3 p,int kd,vec4 q0,vec4 q2,float t,float pat){
  if(kd==K_LEAF){ float ph=q0.w*.13+q2.w*.17, amt=pat>1.5?.024:pat>.5?.085:.017; amt*=1.+wet.y*2.; float k=max(p.y-(pat>.5&&pat<1.5?.2:1.),0.)*amt; p.x+=sin(t*1.7+ph+p.y*.3)*k; p.z+=cos(t*1.3+ph)*k*.6; }
  else if(kd==K_FLAG) p.z+=sin(t*7.+p.y*2.2+p.x*3.+q0.w)*.16*p.x;
}
void main(){
  Draw d=draws[uBase+gl_DrawID]; Mat m=mats[d.mat]; Inst q=inst[gl_BaseInstance+gl_InstanceID]; int kd=int(m.p1.z); vD=uBase+gl_DrawID;
  vec3 p=aP, pp=aP; sway(p,kd,q.r0,q.r2,TIME,m.p1.w);
  if(kd==K_BIRD){ float w=m.p1.w<.5?3.1:5.4,a=m.p1.w<.5?.45:.8; p.y+=abs(p.x)*sin(TIME*w+q.col.w)*a; pp=p; }
#ifdef VELOCITY
  sway(pp,kd,q.p0,q.p2,TIME-wet.w,m.p1.w);
#endif
  vec4 h=vec4(p,1.); vP=vec3(dot(q.r0,h),dot(q.r1,h),dot(q.r2,h)); vN=vec3(dot(q.r0.xyz,aN.xyz),dot(q.r1.xyz,aN.xyz),dot(q.r2.xyz,aN.xyz));
  vec3 c=(int(m.c1.w)&F_VCOL)!=0?aC.rgb*aC.rgb/.7:vec3(1.); if(kd==K_ROAD) c=aC.rgb*aC.rgb; vC=vec4(kd==K_BIRD?c:c*q.col.rgb*q.col.rgb/.7,aC.a); if(kd==K_ROAD) vC.rgb=c;
  vUV=aUV*m.rep.xy; vX=aX; vO=aP; vI=vec2(q.r0.w,q.r2.w); gl_Position=VP*vec4(vP,1.);
#ifdef VELOCITY
  vCur=gl_Position; h=vec4(pp,1.); vPrv=prevVP*vec4(dot(q.p0,h),dot(q.p1,h),dot(q.p2,h),1.);
#endif
}
