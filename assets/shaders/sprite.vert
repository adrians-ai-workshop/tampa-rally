#include "common.glsl"
struct Spr{ vec4 p; vec4 c; vec4 d; vec4 k; }; // pos+size, premultiplied colour (a=0: additive), stretch vector, kind/soft/pull/seed
layout(std430,binding=6) readonly buffer B6{ Spr s[]; }; out vec2 u; out vec4 c; flat out vec4 k; out float vz; uniform int uFirst; uniform float uCity;
void main(){ Spr q=s[uFirst+gl_InstanceID]; vec2 o=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; u=o; k=q.k; vec3 X=vec3(V_M[0].x,V_M[1].x,V_M[2].x), Y=vec3(V_M[0].y,V_M[1].y,V_M[2].y), P=q.p.xyz; float sz=q.p.w; vec3 to=P-cam.xyz; float D=length(to); c=q.c;
  if(uCity>.5){ if(D>5200.||NIGHT<.05){ gl_Position=vec4(2.,2.,2.,1.); return; } sz=max(.9,D*1.9*screen.w); c*=NIGHT*exp(-D/2900.)*smoothstep(40.,160.,D)*(.75+.25*sin(TIME*3.+P.x))*2.4; }
  vec3 W; if(dot(q.d.xyz,q.d.xyz)>0.){ vec3 a=q.d.xyz, b=normalize(cross(a,to)); W=P+a*o.y*.5+b*o.x*sz; } else W=P+(X*o.x+Y*o.y)*sz; W-=normalize(to)*q.k.z; gl_Position=VP*vec4(W,1.); vz=gl_Position.w; if(q.k.y<0.) c*=exp(-D/-q.k.y); }
