#include "common.glsl"
in vec2 vUV; in vec3 vP;
void main(){
#ifdef ALPHA
  if(texture(uMap,vUV).a<.4) discard;
#endif
}
