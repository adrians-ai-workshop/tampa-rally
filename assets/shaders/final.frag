#include "common.glsl"
in vec2 v; out vec4 oC; layout(binding=0) uniform sampler2D uC; layout(binding=1) uniform sampler2D uB; uniform vec4 uF; uniform vec4 uG; // exposure, bloom, aspect, flash | boost, fade, grain, radial blur
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){ vec2 d=v-vec2(.5,.53); float r=length(d*vec2(uF.z,1.)); vec3 c=textureLod(uC,v,0.).rgb;
  if(uG.w>.01){ float k=uG.w*smoothstep(.30,1.,r)*.013, j=ign(gl_FragCoord.xy); vec3 a=c; for(int i=0;i<4;i++) a+=textureLod(uC,v-d*k*(float(i)+j),0.).rgb; c=mix(c,a/5.,smoothstep(.25,.6,r)); }
  c+=textureLod(uB,v,0.).rgb*uF.y; c*=uF.x; c+=vec3(.02,.05,.09)*uG.x*smoothstep(.45,1.1,r); c=aces(c*.78); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.14); c=mix(c,c*c*(3.-2.*c),.16);
  c*=1.-.28*smoothstep(.45,1.15,length((v-.5)*vec2(uF.z*.72,1.1))); c=mix(c,vec3(1.),uF.w); c*=uG.y; c=mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c)); oC=vec4(c+(hash21(gl_FragCoord.xy+fract(TIME)*91.)-.5)*uG.z,1.); }
