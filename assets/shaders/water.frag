#include "common.glsl"
in vec3 vP; layout(location=0) out vec4 oC; uniform vec4 uMapR; uniform float uReflOn; uniform vec4 uShip;
#ifdef VELOCITY
layout(location=1) out vec2 oVel;
#endif
vec2 gr(vec2 p,float e){ float a=texture(uNoise,p).r; return vec2(texture(uNoise,p+vec2(e,0.)).r-a,texture(uNoise,p+vec2(0.,e)).r-a)/e; }
void main(){
  vec3 V=cam.xyz-vP; float D=length(V); V/=D; vec2 p=vP.xz; float t=TIME, fa=1./(1.+D*.0035);
  vec2 g=gr(p*.0062+t*vec2(.0045,.0028),.006)*.017+gr(p*.021-t*vec2(.010,.006),.006)*.022*mix(.5,1.,fa)+gr(p*.083+t*vec2(.022,-.017),.008)*.012*fa;
#ifndef FAST
  g+=gr(p*.31+t*vec2(-.05,.04),.01)*.006*fa*fa;
#endif
  // ship wake
  vec2 w=p-uShip.xy; float al=-dot(w,uShip.zw), ac=dot(w,vec2(-uShip.w,uShip.z)); float wk=0.; if(al>-80.&&al<430.){ float u=(al-60.)/370., ax=abs(ac); wk=step(0.,u)*(exp(-sq((ax-6.-al*.16)/(3.+al*.02)))*.7+exp(-sq(ax/(9.+al*.03)))*.9)*pow(max(1.-u,0.),1.3); wk*=smoothstep(.25,.7,texture(uNoise,vec2(ac*.03,al*.02+t*.05)).g+.12); g+=vec2(uShip.w,-uShip.z)*sign(ac)*.05*exp(-sq((ax-6.-al*.16)/6.))*step(0.,u)*(1.-u); }
  vec3 N=normalize(vec3(-g.x*2.1,1.,-g.y*2.1)); float nv=max(dot(N,V),.02), F=min(.02+.98*pow(1.-nv,5.),.88); vec3 R=reflect(-V,N); R.y=abs(R.y)+.015; R=normalize(R); vec3 sky=skyCol(R); { vec4 cl=mix(textureLod(uCloudA,cloudUV(R),1.),textureLod(uCloudB,cloudUV(R),1.),misc.x); sky=sky*cl.a+cl.rgb; }
  sky+=moonDir.w*vec3(.2,.22,.36);
  if(uReflOn>.5){ vec2 u=gl_FragCoord.xy*screen.zw+vec2(-N.x,-N.z*.0-abs(N.z)*.3)*vec2(.55,.9)*mix(.35,1.,fa); u=clamp(u,vec2(.002),vec2(.998)); vec4 r=texture(uRefl,u); sky=mix(sky,r.rgb/max(r.a,.001),r.a); }
  float sd=(texture(uSdf,(p-uMapR.xy)/uMapR.zw).r*255.-128.)/127.*128., shoal=smoothstep(-95.,-4.,sd), bar=texture(uNoise,p*.0021).g; vec3 deep=vec3(.010,.060,.085), md=vec3(.020,.155,.150), sha=vec3(.115,.300,.235), body=mix(deep,md,smoothstep(.35,.75,bar)*.6+shoal*.5); body=mix(body,sha,shoal*shoal*.8);
  float amb=dot(mid.rgb*.6+hor.rgb*.4,vec3(.33)), sl=max(sunDir.y,0.)*.10; body*=amb*1.45+sunCol.rgb*sl; vec3 c=mix(body,sky,F);
  vec3 H=normalize(V+sunDir.xyz); c+=sunCol.rgb*pow(max(dot(N,H),0.),mix(900.,260.,1.-fa))*mix(1.1,3.2,fa)*step(-.02,sunDir.y); H=normalize(V+moonDir.xyz); c+=vec3(.55,.62,.8)*pow(max(dot(N,H),0.),420.)*2.2*NIGHT*step(0.,moonDir.y);
  float foam=smoothstep(-9.,-1.,sd+(texture(uNoise,p*.05+t*.006).r-.5)*13.)*smoothstep(.42,.75,texture(uNoise,p*.16-t*.01).a); c=mix(c,vec3(.8,.82,.8)*(amb*1.6),foam*.45);
  float cap=smoothstep(.83,.93,texture(uNoise,p*.045+t*vec2(.012,.006)).a)*smoothstep(.5,.72,texture(uNoise,p*.009).b)*fa; c+=vec3(amb)*cap*.30; c=mix(c,(mid.rgb+hor.rgb)*.62,sat(wk)*.75);
  oC=vec4(aerial(c,vP,cam.xyz),1.);
#ifdef VELOCITY
  vec4 a=VP*vec4(vP,1.), b=prevVP*vec4(vP,1.); oVel=(a.xy/a.w-b.xy/b.w)*.5;
#endif
}
