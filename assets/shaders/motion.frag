#include "common.glsl"
in vec2 v; out vec4 oC; layout(binding=0) uniform sampler2D uC; layout(binding=1) uniform sampler2D uV; uniform float uK;
void main(){ vec2 vel=textureLod(uV,v,0.).rg*uK; float l=length(vel*screen.xy); if(l<1.2){ oC=textureLod(uC,v,0.); return; } vel*=min(1.,46./l); float j=ign(gl_FragCoord.xy)-.5; vec3 c=vec3(0.); float w=0.; for(int i=0;i<10;i++){ float t=(float(i)+.5+j)/10.-.5; vec2 u=v+vel*t; vec2 q=textureLod(uV,u,0.).rg*uK; float k=.15+smoothstep(.0,.6,length(q*screen.xy)/max(l,1e-3)); c+=textureLod(uC,u,0.).rgb*k; w+=k; } oC=vec4(c/w,1.); }
