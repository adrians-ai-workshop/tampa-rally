// Sky: gradient, sun, moon, stars, high cirrus and the ray-marched cumulus layer. ENV renders it into the lighting cube.
#include "common.glsl"
in vec2 v; layout(location=0) out vec4 oC;
#ifdef VELOCITY
layout(location=1) out vec2 oVel;
#endif
void main(){
  vec4 f=invVP*vec4(v*2.-1.,.5,1.); vec3 d=normalize(f.xyz/f.w-cam.xyz), d0=d;
#ifdef ENV
  if(d.y<0.){ oC=vec4(mix(vec3(.10,.10,.095),vec3(.5),.12)*(hor.rgb*.55+mid.rgb*.3)*(1.-.4*wet.x)+hor.rgb*.35*exp(d.y*9.),1.); return; }
#endif
  if(clip.x<0.) d.y=max(d.y,0.);
  float hh=max(d.y,0.), night=NIGHT, mu=dot(d,sunDir.xyz); vec3 c=skyCol(vec3(d.x,hh,d.z)); float az=atan(d.x,-d.z), moonV=1.;
#ifndef ENV
  vec2 sp=vec2(az*34.,asin(clamp(d.y,-1.,1.))*42.), id=floor(sp); float h1=hash21(id+.5); vec2 q=fract(sp)-.5-(vec2(hash21(id+3.1),hash21(id+7.7))-.5)*.7;
  c+=smoothstep(.055,.0,length(q))*step(.84,h1)*1.2*(.55+.45*sin(TIME*(1.5+h1*3.)+h1*50.))*pow(night,3.)*(1.-wet.y)*smoothstep(.02,.35,d.y)*vec3(.8,.9,1.);
  c+=sunCol.rgb*smoothstep(.99965,.99985,mu)*5.*smoothstep(-.012,.004,d.y);
#endif
  if(d.y>.004){
    vec2 cp=d.xz/(d.y+.10); float n=texture(uNoise,cp*.055+TIME*.0004).r*.62+texture(uNoise,cp*.19-TIME*.0007).g*.38, ci=smoothstep(.50,.86,n)*smoothstep(.03,.22,d.y);
    vec3 lit=mix(hor.rgb*1.05,sunCol.rgb*.17+glow.rgb*.62,sq(sat(mu*.5+.5))); lit=mix(lit,mid.rgb*1.7+vec3(.01,.012,.02),night*.75); c=mix(c,lit,ci*.55);
  }
#ifndef ENV
  float mm=dot(d,moonDir.xyz); if(mm>0.&&night>0.){ vec3 a=normalize(cross(moonDir.xyz,vec3(0.,1.,0.))), b=cross(a,moonDir.xyz); vec2 mp=vec2(dot(d,a),dot(d,b))/.040; float ml=length(mp), mt=smoothstep(.0,.12,moonDir.y); vec3 mc=mix(vec3(1.5,.72,.34),vec3(1.25,1.3,1.4),mt); float cr=texture(uNoise,mp*.13+.3).r; c=mix(c,mc*(.55+.85*smoothstep(.70,.36,cr))*night*1.35,smoothstep(1.,.965,ml)*night); c+=mc*night*smoothstep(0.,.45,mm)*(.16*exp(-ml*.42)+.035*exp(-ml*.07)); }
#endif
  vec2 uv=cloudUV(d); vec4 A=textureLod(uCloudA,uv,1.), B=textureLod(uCloudB,uv,1.); vec4 cl=mix(A,B,misc.x);
  float body=1.-cl.a, fl=moonDir.w*exp(-sq((abs(mod(az-zen.w+3.1416,6.2832)-3.1416))*2.6)); vec3 cc=cl.rgb+vec3(.75,.8,1.25)*fl*body*(.35+1.1*sat(dot(cl.rgb,vec3(3.)))+.5*texture(uNoise,vec2(az*.8,d.y*2.)).r);
  c=c*cl.a+cc*step(0.,d.y+.02); c+=vec3(.12,.13,.22)*fl*.35*exp(-d.y*3.);
  { float n=texture(uNoise,d.xz/(d.y+.16)*.09+TIME*.004).r*.6+texture(uNoise,d.xz/(d.y+.16)*.31-TIME*.006).g*.4; vec3 ov=(mid.rgb*.75+hor.rgb*.35+vec3(.012,.010,.012))*(.55+.75*n)+moonDir.w*vec3(.30,.32,.5)*n; c=mix(c,ov,wet.y*.86); } oC=vec4(max(c,vec3(0.)),1.);
#ifdef VELOCITY
  vec4 p=prevVP*vec4(cam.xyz+d0*9000.,1.); oVel=(v*2.-1.-p.xy/p.w)*.5;
#endif
}
