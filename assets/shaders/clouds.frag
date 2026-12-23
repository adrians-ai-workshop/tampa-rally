// Towering Gulf cumulus, ray-marched into a sky map a strip at a time. The sun moves slowly, so the cost is spread
// over many frames and even an integrated GPU gets real volumetric clouds.
#include "common.glsl"
out vec4 oC; layout(binding=13) uniform sampler3D uN3; uniform vec2 uSize; uniform int uSteps;
const float LO=1300., HI=7600.;
float dens(vec3 p,bool det,out float hf){
  float east=smoothstep(-22000.,30000.,p.x+.25*p.z); hf=(p.y-LO)/(HI-LO); if(hf<0.||hf>1.) return 0.; vec2 w=p.xz+vec2(TIME*6.,0.);
  float cv=texture(uNoise,w/52000.).r*.60+texture(uNoise,w/17000.+.37).g*.40; float tall=mix(.16,.95,sat(east*1.2)*smoothstep(.45,.80,cv)); float top=tall*(.35+.65*smoothstep(.40,.75,cv)); float h=hf/max(top,.05); if(h>1.) return 0.;
  float prof=smoothstep(0.,.07,h)*(1.-smoothstep(.62,1.,h)); float cov=smoothstep(.47,.74,cv+.05*east);
  vec4 n=textureLod(uN3,vec3(w.x,p.y*1.15,w.y)/9000.,0.); float base=n.r*.72+n.g*.40; float d=sat((base*prof-(1.-cov*.80)*.86)/.24+.02)*cov; if(d<=0.||!det) return d;
  vec4 e=textureLod(uN3,vec3(w.x,p.y,w.y)/2300.+n.g*.1,0.); float er=mix(e.b,1.-e.b,.35*sat(h*2.)); d=sat((d-er*.42*(1.-d*.6))/(1.-.42)); return d; }
float hgp(float c,float g){ return (1.-g*g)/(12.566*pow(1.+g*g-2.*g*c,1.5)); }
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy); vec2 uv=gl_FragCoord.xy/uSize; float el=uv.y*uv.y*1.5707963, az=(uv.x-.5)*6.2831853; vec3 d=vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el));
  float R=6.371e6; float sl=max(d.y,.0); float b0=R*sl; float t0=sqrt(b0*b0+2.*R*LO)-b0, t1=min(sqrt(b0*b0+2.*R*HI)-b0,95000.); if(t0>90000.){ oC=vec4(0.,0.,0.,1.); return; }
  vec3 L=NIGHT>.98?moonDir.xyz:sunDir.xyz; L.y=max(L.y,.045); L=normalize(L); float mu=dot(d,L); float ph=max(hgp(mu,.55)*.70+hgp(mu,-.18)*.50,hgp(mu,.86)*.07);
  float dusk=1.-smoothstep(-6.,2.,sunCol.w*0.+asin(clamp(sunDir.y,-1.,1.))*57.3); vec3 lc=sunCol.rgb*3.3+glow.rgb*glow.w*1.5*(1.-NIGHT*.75)+vec3(.36,.47,.80)*NIGHT*step(.02,moonDir.y)*1.6; vec3 aT=(zen.rgb*.75+mid.rgb*.70)*(1.-.25*NIGHT)+vec3(.004,.005,.009), aB=mix(hor.rgb*.42,glow.rgb*.16,.35*glow.w)*(1.-.35*NIGHT)+vec3(.006,.004,.003)*NIGHT*3.;
  int N=uSteps; float st=(t1-t0)/float(N), T=1., tw=0., ts=0.; vec3 acc=vec3(0.); float t=t0+st*ign(vec2(px)), big=st; int fine=0;
  for(int i=0;i<N*2&&T>.012&&t<t1;i++,t+=st){ if(fine==0) st=big; vec3 p=d*t; p.y=t*sl+t*t/(2.*R); float hf; float D=dens(p,true,hf); if(D<=.001){ if(fine>0) fine--; continue; } if(fine==0){ t-=big; st=big*.28; t+=st*(ign(vec2(px)+37.)-1.); fine=7; continue; } fine=7; float ld=0., ls=170., lt=0.; for(int k=0;k<5;k++){ lt+=ls; float q; ld+=dens(p+L*lt,k<2,q)*ls; ls*=1.75; }
    float sg=D*.0052, tau=ld*.0052; float bl=exp(-tau)+.32*exp(-tau*.28)+.10*exp(-tau*.08); float pw=1.-.62*exp(-sg*420.); vec3 S=lc*ph*bl*pw+mix(aB,aT,sat(hf*2.2+.15))*(.55+.45*(1.-D)); float a=1.-exp(-sg*st); acc+=T*a*S; tw+=T*a*t; ts+=T*a; T*=1.-a; }
  float dist=ts>0.?tw/ts:0., fog=1.-exp(-pow(dist/62000.,1.3)); acc=mix(acc,skyCol(d)*(1.-T),fog); float edge=smoothstep(95000.,60000.,t0); acc*=edge; T=mix(1.,T,edge); oC=vec4(acc,T); }
