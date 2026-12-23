// MSAA resolve weighted by luminance, so bright lights keep clean edges
in vec2 v; layout(location=0) out vec4 oC; layout(location=1) out vec2 oV;
layout(binding=0) uniform sampler2DMS uC;
#ifdef VELOCITY
layout(binding=1) uniform sampler2DMS uV;
#endif
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec3 c=vec3(0.); float w=0.; vec2 b=vec2(0.); float bl=-1.; for(int i=0;i<SAMPLES;i++){ vec3 s=texelFetch(uC,p,i).rgb; s=(s.r+s.g+s.b<1e4)?min(s,vec3(60.)):vec3(0.); float k=1./(1.+max(s.r,max(s.g,s.b))*1.3); c+=s*k; w+=k;
#ifdef VELOCITY
  vec2 q=texelFetch(uV,p,i).rg; if(dot(q,q)>bl){ bl=dot(q,q); b=q; }
#endif
  } oC=vec4(c/w,1.); oV=b; }
