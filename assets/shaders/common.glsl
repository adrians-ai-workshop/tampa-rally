// Shared by every program. FAST is defined for the integrated-GPU tier.
layout(std140, binding=0) uniform Frame {
  mat4 VP, V_M, P_M, invVP, prevVP;          // current pass camera (prevVP: last frame's main camera)
  mat4 CSM[4]; vec4 csmTexel;            // world -> shadow uv/depth, metres per texel
  vec4 cam;                              // xyz, time
  vec4 sunDir, sunCol, moonDir, zen, mid, hor, glow; // w: sunDir=night, sunCol=haze, moonDir=flash, zen=flashAz, glow=amount
  vec4 lightDir, lightCol, hemiS, hemiG; // the shadow-casting light (sun or moon)
  vec4 clip;                             // y clip plane for planar reflections: discard when p.y*clip.x < clip.y
  vec4 screen;                           // internal w,h, 1/w,1/h
  vec4 wet;                              // wetness, rain, near plane, dt
  vec4 misc;                             // cloud blend, env max mip, frame index, player light boost
  vec4 cubePos;                          // where the car reflection cube was captured
};
layout(binding=0) uniform sampler2D uMap; layout(binding=1) uniform sampler2D uEmap; layout(binding=2) uniform sampler2D uNoise; layout(binding=3) uniform sampler2DArrayShadow uShadow;
layout(binding=4) uniform samplerCube uSky; layout(binding=5) uniform samplerCube uCube; layout(binding=6) uniform sampler2D uCloudA; layout(binding=7) uniform sampler2D uCloudB;
layout(binding=8) uniform sampler2D uSdf; layout(binding=9) uniform sampler2D uAO; layout(binding=10) uniform sampler2D uPrevCol; layout(binding=11) uniform sampler2D uDepthLo; layout(binding=12) uniform sampler2D uRefl;
#define TIME cam.w
#define NIGHT sunDir.w
#define PI 3.14159265
float sat(float x){ return clamp(x,0.,1.); } float sq(float x){ return x*x; }
float hash21(vec2 p){ vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec3 skyCol(vec3 d){
  float h=max(d.y,0.); vec3 c=mix(hor.rgb,mid.rgb,smoothstep(0.,.20,h)); c=mix(c,zen.rgb,smoothstep(.10,.80,h));
  vec2 sd=normalize(sunDir.xz+1e-5), dd=normalize(d.xz+1e-5); float s=sat(dot(sd,dd)*.5+.5);
  c=mix(c,glow.rgb,sat(glow.w*exp(-h*5.)*pow(s,3.2)));
  float k=max(dot(d,sunDir.xyz),0.); return c+sunCol.rgb*(pow(k,10.)*.02+pow(k,140.)*.09);
}
// distant geometry dissolves into the sky colour actually behind it
vec3 aerial(vec3 col,vec3 wp,vec3 c0){
  vec3 v=wp-c0; float D=length(v); v/=D; float hz=sunCol.w*(1.+1.6*wet.y); float f=1.-exp(-pow(D*hz,1.25)); f*=mix(1.,.55,smoothstep(60.,260.,wp.y));
  vec3 s=skyCol(normalize(vec3(v.x,max(v.y,.012),v.z)))*mix(1.,.92,NIGHT); s=mix(s,mix(s,vec3(dot(s,vec3(.33))),.5)*.8,wet.y); return mix(col,s+moonDir.w*vec3(.10,.11,.19),f);
}
vec2 cloudUV(vec3 d){ return vec2(atan(d.x,-d.z)/6.2831853+.5, sqrt(sat(asin(clamp(d.y,0.,1.))/1.5707963))); }
