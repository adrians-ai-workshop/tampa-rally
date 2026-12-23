#include "common.glsl"
// Rain: streaks in a box that follows the camera, stretched by relative velocity
out float a; out vec2 u; uniform vec3 uVel; float h(float n){ return fract(sin(n)*43758.5453); }
void main(){ int i=gl_InstanceID; float n=float(i); vec3 B=vec3(34.,20.,34.), r=vec3(h(n*1.17),h(n*3.31),h(n*7.77))*B; vec3 fall=vec3(1.4,-13.,.7); r+=fall*TIME*(.85+.3*h(n*9.1)); r=mod(r-cam.xyz,B)-B*.5; vec3 P=cam.xyz+r, st=(fall-uVel)*.018; if(length(st)>1.7) st*=1.7/length(st); vec3 sd=normalize(cross(st,r+1e-3)); float D=length(r); vec2 o=vec2(gl_VertexID&1,gl_VertexID>>1); u=o; P+=st*(o.y-.5)+sd*(o.x-.5)*(.009+D*.0011); a=wet.y*smoothstep(17.,9.,D)*smoothstep(.8,2.4,D); gl_Position=VP*vec4(P,1.); if(n>12000.*wet.y) gl_Position=vec4(2.); }
