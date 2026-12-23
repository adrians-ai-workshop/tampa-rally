out vec4 oC; uniform vec2 uZ; // slice, size
// Tileable Perlin-Worley (r) and three octaves of Worley (gba)
uvec3 pcg(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 h3(ivec3 p,int n){ p=((p%n)+n)%n; return vec3(pcg(uvec3(p)+uvec3(n*7)))/4294967295.; }
float wor(vec3 p,int n){ p*=float(n); ivec3 i=ivec3(floor(p)); vec3 f=p-vec3(i); float m=9.; for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ ivec3 o=ivec3(x,y,z); vec3 d=vec3(o)+h3(i+o,n)-f; m=min(m,dot(d,d)); } return 1.-sqrt(m); }
float per(vec3 p,int n){ p*=float(n); ivec3 i=ivec3(floor(p)); vec3 f=p-vec3(i), u=f*f*f*(f*(f*6.-15.)+10.); float r[8]; for(int k=0;k<8;k++){ ivec3 o=ivec3(k&1,(k>>1)&1,k>>2); r[k]=dot(h3(i+o,n)*2.-1.,f-vec3(o)); } return mix(mix(mix(r[0],r[1],u.x),mix(r[2],r[3],u.x),u.y),mix(mix(r[4],r[5],u.x),mix(r[6],r[7],u.x),u.y),u.z); }
float rm(float v,float a,float b,float c,float d){ return c+(v-a)/(b-a)*(d-c); }
void main(){ vec3 p=vec3(gl_FragCoord.xy,uZ.x+.5)/uZ.y; float pf=0.,am=1.,t=0.; int n=4; for(int i=0;i<4;i++){ pf+=per(p,n)*am; t+=am; am*=.55; n*=2; } pf=clamp(pf/t*1.1+.5,0.,1.);
  float w0=wor(p,4),w1=wor(p,8),w2=wor(p,16),w3=wor(p,32); float a=w0*.625+w1*.25+w2*.125; oC=vec4(clamp(rm(pf,a-1.,1.,0.,1.),0.,1.),a,w1*.625+w2*.25+w3*.125,w2*.7+w3*.3); }
