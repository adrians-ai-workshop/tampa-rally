// Every opaque surface. PROG selects a family so each program stays small:
// 0 misc, 1 road, 2 ground, 3 facades, 4 foliage, 5 car paint and glass. SIMPLE is used for reflection captures.
#include "scene.glsl"
in vec3 vP; in vec3 vN; in vec4 vC; in vec2 vUV; in vec4 vX; in vec3 vO; flat in int vD; flat in vec2 vI;
#ifdef VELOCITY
in vec4 vCur, vPrv; layout(location=1) out vec2 oVel;
#endif
layout(location=0) out vec4 oC;
#include "light.glsl"

vec3 groundCol(vec2 q){ vec4 a=texture(uNoise,q*.0031), b=texture(uNoise,q*.037), e=texture(uNoise,q*.21); vec3 g=mix(vec3(.105,.150,.042),vec3(.205,.215,.075),smoothstep(.25,.75,a.r*.5+b.g*.5)); g=mix(g,vec3(.30,.26,.15),smoothstep(.62,.86,b.r)*.55); g*=.70+.55*e.a;
#if !defined(FAST) && !defined(SIMPLE)
  float D=length(vP-cam.xyz); g*=mix(1.,.62+.76*texture(uNoise,q*1.7).a,exp(-D/45.));
#endif
  return g*mix(1.,.80,smoothstep(.4,.7,a.g)); }

#if PROG==1
#define LW 3.65
float ln(float d,float w,float f){ return smoothstep(w*.5+f*.8,w*.5-f*.5,abs(d))*clamp(w/(f*1.1),.35,1.); }
float puddle(vec2 p){ return smoothstep(.46,.66,texture(uNoise,p*.013).r*.6+texture(uNoise,p*.047).g*.4); }
void road(inout Surf S,float D){
  float d=vX.x, s=vX.y, lN=vX.z, conc=step(.5,vC.r), race=vC.b, L0=-lN*LW*.5, R0=-L0, x=(d-L0)/LW, fw=fwidth(d), fs=fwidth(s);
  vec4 n1=texture(uNoise,vec2(d,s)*.021), n2=texture(uNoise,vec2(d*.23,s*.031)), n3=texture(uNoise,vec2(d,s)*.31);
  vec3 asp=mix(vec3(.082,.083,.087),vec3(.115,.114,.114),n1.r)*(.86+.30*n3.a), con=mix(vec3(.30,.29,.27),vec3(.37,.355,.33),n1.g)*(.86+.24*n3.a), c=mix(asp,con,conc);
  // wheel paths, oil line, transverse joints, repairs, rubber
  float inl=step(0.,x)*step(x,lN), fx=fract(x), wp=exp(-sq((abs(fx-.5)-.24)*8.)); c*=1.-inl*wp*(.13+.17*n2.r); c*=1.-inl*exp(-sq((fx-.5)*9.))*.10;
#ifndef SIMPLE
  { float g1=texture(uNoise,vec2(d,s)*1.9).a, g2=texture(uNoise,vec2(d*1.3,s)*.83).a, nr=exp(-D/26.); c*=1.+(g1*.75+g2*.55-.62)*.55*nr; S.rough-=g1*.12*nr; }
  float jl=mix(12.2,18.3,race), js=mod(s,jl); c*=1.-conc*.55*smoothstep(.07+fs,.0,min(js,abs(js-jl)))*clamp(.14/fs,0.,1.);
  // tar-sealed cracks wander across older asphalt
  { float cr=abs(texture(uNoise,vec2(d,s)*.019+n2.xy*.02).b-.5), cw=fwidth(cr); c*=1.-(1.-conc)*inl*.5*smoothstep(.006+cw,.001,cr)*step(.55,n1.b)*clamp(.004/cw,0.,1.); }
#endif
  float patchy=step(.80,texture(uNoise,floor(vec2(x,s/17.))*.137).a)*(1.-conc)*inl; c*=1.-patchy*.20; float rub=smoothstep(.60,.9,texture(uNoise,vec2(d*.16+3.3,s*.0045)).b)*inl; c*=1.-rub*.30*smoothstep(.30,.7,n2.g);
  float dash=mod(s,12.19), dm=smoothstep(-fs,fs,dash)*smoothstep(3.05+fs,3.05-fs,dash), k=floor(x+.5), isL=step(.5,k)*step(k,lN-.5), white=ln((x-k)*LW,.15,fw)*isL*dm; white=max(white,ln(d-R0,.17,fw)); float yel=ln(d-L0,.17,fw);
  float worn=.70+.30*smoothstep(.18,.5,n3.g+n1.b*.4); c=mix(c,vec3(.80,.79,.75),white*worn); c=mix(c,vec3(.80,.50,.05),yel*worn);
  float sh=max(-x*LW,(x-lN)*LW), rs=mod(s,.30)/.30; c*=1.-.30*step(.25,sh)*step(sh,.66)*step(.45,rs)*clamp(.3/fs-.6,0.,1.)*(1.-conc); c=mix(c,c*vec3(.90,.88,.84),step(0.,sh)*.55);
  // raised pavement markers glow in the headlights
  float rp=mod(s+6.,12.19), dotm=smoothstep(.075+fs*.55,.0,length(vec2((x-k)*LW,rp-.1)*vec2(1.,.8)))*step(-.5,k)*step(k,lN+.5); vec3 rc=k<.5?vec3(1.,.62,.08):vec3(.95,.97,1.); c=mix(c,rc*.8,dotm*.8);
  float mk=max(white,yel)*worn; S.alb=c; S.rough=S.rough*mix(.86,1.08,texture(uNoise,vec2(d,s)*.05).g)-mk*.18;
  S.emis=(dotm*(k<.5?vec3(1.,.55,.05):vec3(1.))*1.5+mk*c*.8)*NIGHT*exp(-D/70.);
  float pud=wet.x*puddle(vec2(d*1.5,s)); S.alb*=1.-.45*wet.x; S.alb*=1.-.35*pud; S.rough=mix(S.rough,mix(.30,.05,pud),wet.x); S.trans=-pud; // trans < 0 carries the puddle mask
}
#endif

#if PROG==1 && !defined(SIMPLE) && !defined(FAST)
// Screen-space reflections against the low-res prepass, coloured from last frame
vec4 ssr(vec3 P,vec3 R,float j){
  float t=.4+j*.6, st=.6; for(int i=0;i<30;i++){ vec3 q=P+R*t; vec4 c=VP*vec4(q,1.); if(c.w<=0.) break; vec2 u=c.xy/c.w*.5+.5; if(any(lessThan(u,vec2(.0)))||any(greaterThan(u,vec2(1.)))) break; float zb=textureLod(uDepthLo,u,0.).r; if(zb>0.){ float ze=wet.z/zb, dz=c.w-ze; if(dz>0.&&dz<st*1.6+.6){ vec4 o=prevVP*vec4(q,1.); vec2 v=o.xy/o.w*.5+.5; if(o.w<=0.||any(lessThan(v,vec2(0.)))||any(greaterThan(v,vec2(1.)))) break; vec2 e=smoothstep(vec2(0.),vec2(.10),v)*smoothstep(vec2(0.),vec2(.10),1.-v); return vec4(min(textureLod(uPrevCol,v,1.5).rgb,vec3(30.)),e.x*e.y*(1.-t/140.)); } } st*=1.16; t+=st; } return vec4(0.);
}
#endif

#if PROG==3
float hs(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5); }
void facade(inout Surf S){ // window grids, floors and lit rooms are all computed, so towers stay crisp up close
  float sty=floor(vX.w+.5); if(sty<.5) return; float fh=3.7,bw=3.2,wx=.66,wy=.58; if(sty<1.5){fh=3.8;bw=1.55;wx=.93;wy=.80;} else if(sty<2.5){fh=3.8;bw=4.6;wx=.97;wy=.52;} else if(sty<3.5){fh=3.9;bw=2.7;wx=.55;wy=.88;} else if(sty<4.5){fh=3.1;bw=5.2;wx=.78;wy=.66;} else {fh=3.7;bw=2.5;wx=.52;wy=.52;}
  vec2 c=vec2(vX.x/bw,vX.y/fh), f=fract(c), id=floor(c), w=fwidth(c); float ax=smoothstep(.5*wx+w.x,.5*wx-w.x,abs(f.x-.5)), ay=smoothstep(.5*wy+w.y,.5*wy-w.y,abs(f.y-.5)), m=ax*ay, far=clamp(max(w.x,w.y)*1.3-.35,0.,1.); m=mix(m,wx*wy,far); float gl=m*step(3.,vX.y);
  vec3 gc=mix(vec3(.045,.07,.095),vec3(.035,.085,.10),fract(vX.z*3.7)); if(sty<1.5) gc=mix(vec3(.05,.10,.16),vec3(.04,.12,.13),fract(vX.z*5.1)); S.alb=mix(S.alb*(.88+.12*step(.06,f.y)),gc,gl);
  float r=hs(id+vX.z*91.), fl=hs(vec2(id.y,vX.z*17.)), on=step(sty>3.5&&sty<4.5?.63:.71,r*.7+fl*.3), lit=mix(on*m,.22*wx*wy,far)*step(3.,vX.y)*(.45+.9*hs(id*1.7+3.)); if(sty>3.5&&sty<4.5) S.alb=mix(S.alb,vec3(.86,.85,.82),step(f.y,.16)*(1.-far));
#if !defined(SIMPLE) && !defined(FAST)
  // fake interiors: a ceiling line and back wall shift with the view angle inside lit rooms
  if(on>.5&&far<.5){ vec3 v=normalize(vP-cam.xyz); vec2 q=f+vec2(dot(v,normalize(cross(S.N,vec3(0.,1.,0.)))),v.y)*.35; lit*=.55+.75*smoothstep(.1,.9,q.y)*(.6+.4*step(.35,fract(q.x*1.7+r))); }
#endif
  S.rough=mix(.82,.07,gl); S.metal=.55*gl; S.envI=mix(1.,1.35,gl); if(gl>.5) S.N=normalize(S.N+(vec3(hs(id),hs(id+7.),hs(id+3.))-.5)*.018*(1.-far));
  S.emis+=mix(vec3(1.,.70,.38),vec3(.78,.90,1.),step(.62,hs(floor(vX.xy/vec2(9.,3.8))+vX.z)))*lit*NIGHT*1.55;
}
#endif

#if PROG==5
void livery(inout vec3 c,Mat m){
  vec3 p=vO; float ax=abs(p.x),a=0.,b=0.; int pt=int(m.p1.w);
  #define E(v,e) smoothstep(e+fwidth(v)+1e-4,e-fwidth(v)-1e-4,v)
  if(pt==0){ a=E(abs(ax-.235),.115); b=E(abs(ax-.385),.013); }
  else if(pt==1){ float q=p.z*.62+p.y*1.15; a=step(.62,ax)*E(abs(q-.72),.20); b=step(.62,ax)*E(abs(q-1.04),.045); a=max(a,(1.-step(.62,ax))*E(abs(p.x+.32),.17)); }
  else if(pt==2){ float q=(p.z+2.3)/4.6; a=smoothstep(.12,.85,q+.10*sin(p.y*9.)); b=E(abs(fract(q*9.)-.5),.5*smoothstep(.55,1.05,q))*step(p.y,.70)*step(.6,ax); }
  else if(pt==3){ float q=step(.5,fract(p.z*3.2))+step(.5,fract((p.y+ax*step(ax,.6))*3.2)); a=step(q,1.5)*step(.5,q)*smoothstep(.35,1.5,p.z); b=E(abs(p.y-.36),.03)*step(.7,ax); }
  else if(pt==4){ float q=.30+.17*smoothstep(-2.4,2.2,p.z); a=step(p.y,q); b=E(abs(p.y-q-.03),.016); a=max(a,E(ax,.20)*step(.6,p.y)); }
  else { float q=p.z*.8+p.y*.7; a=E(abs(fract(q*.95+.1)-.5),.23)*step(.55,ax)*smoothstep(-1.6,-.4,p.z); b=E(abs(ax-.10),.05); }
  c=mix(c,m.c1.rgb,sat(a)); c=mix(c,m.c2.rgb,sat(b));
}
#endif

#if PROG==0
float tri(vec2 p,vec2 a,vec2 b,vec2 c){ vec2 e0=b-a,e1=c-b,e2=a-c,v0=p-a,v1=p-b,v2=p-c; float s=sign(e0.x*e2.y-e0.y*e2.x); return min(min(s*(v0.x*e0.y-v0.y*e0.x)/length(e0),s*(v1.x*e1.y-v1.y*e1.x)/length(e1)),s*(v2.x*e2.y-v2.y*e2.x)/length(e2)); }
float bolt(vec2 p){ return max(max(tri(p,vec2(.10,.86),vec2(-.36,.36),vec2(.06,.42)),tri(p,vec2(-.36,.36),vec2(.30,.50),vec2(.06,.42))),max(tri(p,vec2(-.06,.40),vec2(.36,.50),vec2(-.20,.02)),tri(p,vec2(.10,.86),vec2(.02,.46),vec2(-.30,.40)))); }
void misc0(inout Surf S,int kd,Mat m,float gl,vec4 tx,float D){
  vec3 e=m.emis.rgb*m.emis.w; if(m.rep.w>.5) e*=texture(uEmap,vUV).rgb; float pulse=m.p1.y>0.?.12+.88*sat(sin(TIME*m.p1.y+vI.x)*1.6):1.;
  if(kd==K_CONC){ float n=texture(uNoise,vec2(vP.x+vP.z,vP.y*1.7)*.055).r, q=texture(uNoise,vec2(vP.x-vP.z,vP.y*.35)*.17).g; S.alb*=(.76+.34*n)*(1.-.16*smoothstep(.55,.85,q));
#ifndef SIMPLE
    S.alb*=1.-.13*smoothstep(.45,.75,texture(uNoise,vec2((vP.x+vP.z)*.9,vP.y*.06)).a)*step(abs(S.N.y),.5)*exp(-D/90.);
#endif
  }
  else if(kd==K_GLOW) S.emis=e*mix(m.p0.w,1.,NIGHT)*pulse;
  else if(kd==K_SIGN) S.emis=e*mix(.10,1.05,NIGHT)*(.45+.75*exp(-D/90.));
  else if(kd==K_LTEXT) S.emis=e*mix(.12,1.,NIGHT);
  else if(kd==K_STAY||kd==K_PYLON){ float q=length(vP.xz-m.c2.xz)/380., hh=(vP.y-62.)/70., a=q*2.2-TIME*.22+hh*.8; vec3 lc=.5+.5*cos(6.2831*(a*.5+vec3(.02,.36,.66))); lc=mix(lc,vec3(.08,.32,1.),.42); S.emis=lc*NIGHT*smoothstep(-.12,.02,hh)*(kd==K_STAY?1.9:.34); }
  else if(kd==K_TROP) S.emis=vec3(1.,.42,.08)*NIGHT*.7;
  else if(kd==K_BOLT){ float b=bolt(vUV), w=max(fwidth(b),.004), on=smoothstep(-w,w,b), ed=exp(-max(-b,0.)*16.), pu=.86+.14*sin(TIME*1.8-vUV.y*5.), fl=step(.985,fract(sin(floor(TIME*9.))*91.7))*.6+moonDir.w; vec3 blue=vec3(.01,.10,1.)*pu*3.4+vec3(.03,.22,.9)*ed*1.2; S.emis=mix(blue,vec3(11.,12.,13.),on)*(1.+fl)*mix(.30,1.,NIGHT); S.alb*=.2; }
  else if(kd==K_HOUSE){ if(vX.x>.5){ float h=fract(sin(vI.x*12.98+vI.y*78.2)*4375.5); S.emis=mix(vec3(1.,.62,.28),vec3(.75,.85,1.),step(.8,h))*step(.28,fract(h*7.3))*NIGHT*2.6*(vX.x>1.5?1.4:1.); S.rough=.15; } }
  else if(kd==K_TENT) S.emis=mix(vec3(.95,.25,.75),vec3(.25,.45,1.),.5+.5*sin(vP.x*.05+TIME*.6))*NIGHT*.55+vec3(.9,.85,.75)*NIGHT*.12;
  else if(kd==K_WHEELL){ float a=vP.y*.09-TIME*1.4; S.emis=(.5+.5*cos(6.283*(a*.5+vec3(0.,.33,.67))))*mix(.5,7.,NIGHT); }
  else if(kd==K_COASTER) S.emis=S.alb*NIGHT*(.35+.65*step(.5,fract(vP.x*.11+vP.y*.13-TIME*.7)))*1.5;
  else if(kd==K_TAIL||kd==K_HEAD) S.emis=m.emis.rgb*gl;
  else S.emis=e;
}
#endif

void main(){
  if(vP.y*clip.x<clip.y) discard;
  Draw dr=draws[vD]; Mat m=mats[dr.mat]; int kd=int(m.p1.z), fl=int(m.c1.w); vec3 V=cam.xyz-vP; float D=length(V); V/=D;
  Surf S; S.N=normalize(vN); if((fl&F_DOUBLE)!=0&&kd!=K_LEAF&&dot(S.N,V)<0.) S.N=-S.N; S.alb=m.color.rgb*vC.rgb; S.rough=m.p0.x; S.metal=m.p0.y; S.envI=m.p0.z; S.emis=vec3(0.); S.trans=0.; S.ao=vC.a; float alpha=m.color.a;
#if defined(AOTEX)
  S.ao=min(S.ao,texture(uAO,gl_FragCoord.xy*screen.zw).r*1.02);
#endif
#if PROG==1
  S.alb=vec3(.1); road(S,D);
#elif PROG==2
  if(kd==K_LAND){ float sd=(texture(uSdf,vUV).r*255.-128.)/127.*128.+(texture(uNoise,vP.xz*.013).r-.5)*9.; vec3 g=groundCol(vP.xz); float sand=smoothstep(16.,3.,sd); g=mix(g,vec3(.40,.35,.25)*(.85+.3*texture(uNoise,vP.xz*.09).a),sand*.80); g=mix(g,vec3(.13,.115,.085),smoothstep(1.2,.15,vP.y)); S.alb=g; S.rough=mix(1.,.35,smoothstep(.8,.1,vP.y)); }
  else S.alb=groundCol(vP.xz);
#elif PROG==3
  facade(S);
#elif PROG==4
  vec4 t=texture(uMap,vUV); float am=m.p1.x;
  #ifdef A2C
  alpha=sat((t.a-am)/max(fwidth(t.a),1e-4)+.5); if(alpha<.02) discard;
  #else
  if(t.a<am) discard;
  #endif
  S.alb*=t.rgb*.80; S.trans=1.; S.ao=min(1.,.55+.45*vC.g);
#elif PROG==5
  if(kd==K_PAINT){ S.alb=m.color.rgb; livery(S.alb,m);
  #ifndef SIMPLE
    float fk=texture(uNoise,vO.xz*7.+vO.y*5.).a; S.alb*=.93+.14*fk;
  #endif
  }
#else
  vec4 t=vec4(1.); if(m.rep.z>.5){ t=texture(uMap,vUV); if(m.p1.x>0.&&t.a<m.p1.x) discard; if(kd==K_NET) if(hash21(gl_FragCoord.xy)>t.a*m.color.a) discard; S.alb*=t.rgb; } misc0(S,kd,m,dr.glow,t,D);
#endif
  if((fl&F_LAMBERT)!=0) { S.rough=1.; }
  vec3 c; float up=wet.x;
#if PROG==1
  float pud=-S.trans; S.trans=0.;
  #if !defined(SIMPLE)
  if(up>.02){ // rain rings and film: perturb the normal, then reflect the world
    vec2 q=vP.xz*1.6; vec2 rn=vec2(0.); for(int k=0;k<2;k++){ vec2 c0=q*(1.+float(k)*.7)+float(k)*17.3, id=floor(c0), f=fract(c0)-.5; float h=hash21(id+float(k)*31.), tt=fract(TIME*1.3+h); vec2 o=(vec2(h,fract(h*7.7))-.5)*.5; float r=length(f-o), w=sin((r-tt*.5)*60.)*smoothstep(.10,.0,abs(r-tt*.5))*(1.-tt); rn+=normalize(f-o+1e-4)*w; } vec2 nz=texture(uNoise,vP.xz*.35).rg-.5; S.N=normalize(S.N+vec3(rn.x*.05*wet.y*exp(-D/18.)+nz.x*.018*(1.-pud),0.,rn.y*.05*wet.y*exp(-D/18.)+nz.y*.018*(1.-pud))*up); }
  #endif
  c=shade(S,vP,V);
  #if !defined(SIMPLE) && !defined(FAST)
  if(up>.02){ vec3 R=reflect(-V,S.N); R.y=max(R.y,.01); float F=.02+.98*pow(1.-max(dot(S.N,V),0.),5.); vec4 r=ssr(vP+S.N*.03,normalize(R),ign(gl_FragCoord.xy+misc.z*3.)); c=mix(c,r.rgb,r.a*min(F*(.55+.9*pud),.85)*up); }
  #endif
#elif PROG==5
  // two layers: metallic base under a mirror clear coat that sees the live reflection cube
  vec3 N=S.N; float nv=max(dot(N,V),.02); vec3 R=reflect(-V,N); vec3 Rc=R;
  float Fc=.04+.96*pow(1.-nv,5.); 
  #if defined(SIMPLE)
  vec3 cr=textureLod(uSky,R,1.).rgb;
  #else
  vec3 cr=textureLod(uCube,Rc,.35).rgb; float hz=smoothstep(-.02,.0,R.y); cr=min(cr,vec3(28.));
  #endif
  S.envI=kd==K_PAINT?1.35:0.; c=shade(S,vP,V)*(1.-Fc); float so=sat(S.ao*1.25-.1);
  if(kd==K_GLASS){ c+=cr*mix(.06,1.,pow(1.-nv,3.))*so; } else c+=cr*Fc*1.25*so;
  if(lightCol.w>0.){ vec3 H=normalize(lightDir.xyz+V); float nl=dot(N,lightDir.xyz); if(nl>0.) c+=lightCol.rgb*shadowAt(vP,N,nl)*nl*min(D_GGX(sat(dot(N,H)),.0045)*.25,90.)*(.04+.96*pow(1.-sat(dot(V,H)),5.)); }
  c+=localLights(vP,N,V,vec3(.05),vec3(0.),nv,.012);
#else
  c=shade(S,vP,V);
#endif
  alpha*=1.-dr.a; c=aerial(c,vP,cam.xyz); oC=vec4(max(c,vec3(0.)),alpha);
#if defined(SIMPLE)
  oC.a=1.;
#endif
#ifdef VELOCITY
  oVel=(vCur.xy/vCur.w-vPrv.xy/vPrv.w)*.5;
#endif
}
