in vec2 v; out vec4 oC; layout(binding=0) uniform sampler2D uC; uniform vec4 uPx; // texel, first, scale
void main(){
#ifdef UP
  vec2 p=uPx.xy; vec3 c=texture(uC,v).rgb*4.; c+=(texture(uC,v+p*vec2(1,0)).rgb+texture(uC,v-p*vec2(1,0)).rgb+texture(uC,v+p*vec2(0,1)).rgb+texture(uC,v-p*vec2(0,1)).rgb)*2.; c+=texture(uC,v+p).rgb+texture(uC,v-p).rgb+texture(uC,v+p*vec2(1,-1)).rgb+texture(uC,v+p*vec2(-1,1)).rgb; oC=vec4(c/16.*uPx.w,1.);
#else
  vec3 c=vec3(0.); float w=0.; for(int i=0;i<4;i++)for(int j=0;j<1;j++){ vec2 o=(vec2(i&1,i>>1)*2.-1.)*uPx.xy; vec3 s=min(texture(uC,v+o).rgb,vec3(24.)); float k=1.; if(uPx.z>.5){ float l=max(s.r,max(s.g,s.b)); s*=smoothstep(1.5,3.2,l); k/=1.+l*.30; } c+=s*k; w+=k; } oC=vec4(c/w,1.);
#endif
}
