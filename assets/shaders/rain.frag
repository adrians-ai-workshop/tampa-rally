#include "common.glsl"
in float a; in vec2 u; layout(location=0) out vec4 oC; void main(){ float x=1.-abs(u.x*2.-1.); vec3 c=(hemiS.rgb*.35+hor.rgb*.5+moonDir.w*vec3(.5,.55,.8)+vec3(.05,.045,.035)); oC=vec4(c*a*x*.42,a*x*.10); }
