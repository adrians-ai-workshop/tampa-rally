// Shadows, clustered lights, GGX, wet-road reflections.
struct Light{ vec4 pos; vec4 col; vec4 dir; }; // pos.w radius, col.w cos(inner), dir.w cos(outer) (-2: omni)
layout(std430,binding=3) readonly buffer B3{ Light lights[]; };
layout(std430,binding=4) readonly buffer B4{ uint clusters[]; }; // offset<<8 | count
layout(std430,binding=5) readonly buffer B5{ uint lightIdx[]; };
const ivec3 CL=ivec3(16,9,24); const float ZN=2., ZF=420.;
float shadowTap(vec3 uv,int c){ return texture(uShadow,vec4(uv.xy,float(c),uv.z)); }
float shadowAt(vec3 P,vec3 N,float nl){
  int c=0; vec3 u; for(;c<4;c++){ if(csmTexel[c]<=0.) return 1.; vec3 q=P+N*csmTexel[c]*(1.2+1.6*(1.-nl)); u=(CSM[c]*vec4(q,1.)).xyz; if(all(greaterThan(u.xy,vec2(.012)))&&all(lessThan(u.xy,vec2(.988)))&&u.z<1.) break; }
  if(c==4) return 1.; vec2 px=1./vec2(textureSize(uShadow,0).xy); u.z-=.0004+.0003*float(c);
#if defined(SIMPLE)
  return shadowTap(u,c);
#elif defined(FAST)
  float s=0.; s+=shadowTap(u+vec3(px*vec2(-.7,-.4),0.),c); s+=shadowTap(u+vec3(px*vec2(.4,-.7),0.),c); s+=shadowTap(u+vec3(px*vec2(.7,.4),0.),c); s+=shadowTap(u+vec3(px*vec2(-.4,.7),0.),c); return s*.25;
#else
  float s=0., a=ign(gl_FragCoord.xy)*6.2832, r=c==0?2.6:c==1?1.7:1.2; for(int i=0;i<12;i++){ float t=a+float(i)*2.39996, q=sqrt((float(i)+.5)/12.)*r; s+=shadowTap(u+vec3(vec2(cos(t),sin(t))*q*px,0.),c); } return s/12.;
#endif
}
float D_GGX(float nh,float a){ float a2=a*a,d=nh*nh*(a2-1.)+1.; return a2/(PI*d*d); }
float V_Fast(float nl,float nv,float a){ return .5/mix(2.*nl*nv,nl+nv,a+1e-4); }
vec3 envBRDF(vec3 f0,float r,float nv){ vec4 q=r*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04); float a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y; vec2 ab=vec2(-1.04,1.04)*a+q.zw; return f0*ab.x+ab.y; }
struct Surf{ vec3 alb; float rough; float metal; float ao; vec3 N; vec3 emis; float envI; float trans; };
vec3 brdf(vec3 N,vec3 f0,vec3 dif,vec3 L,vec3 V,float nv,float a){ float nl=dot(N,L); if(nl<=0.) return vec3(0.); vec3 H=normalize(L+V); float nh=sat(dot(N,H)),vh=sat(dot(V,H)); vec3 F=f0+(1.-f0)*pow(1.-vh,5.); return (dif/PI+F*min(D_GGX(nh,a)*V_Fast(nl,nv,a),40.))*nl; }
vec3 localLights(vec3 P,vec3 N,vec3 V,vec3 f0,vec3 dif,float nv,float a){
  vec3 o=vec3(0.);
#ifndef SIMPLE
  float z=-dot(vec4(V_M[0].z,V_M[1].z,V_M[2].z,V_M[3].z),vec4(P,1.)); if(z>=ZF) return o;
  ivec3 c=ivec3(ivec2(gl_FragCoord.xy*screen.zw*vec2(CL.xy)),int(max(log(max(z,ZN)/ZN)/log(ZF/ZN),0.)*float(CL.z))); c=clamp(c,ivec3(0),CL-1); uint e=clusters[c.x+CL.x*(c.y+CL.y*c.z)], n=e&255u, b=e>>8;
  for(uint i=0u;i<n;i++){ Light l=lights[lightIdx[b+i]]; vec3 d=l.pos.xyz-P; float r2=dot(d,d); if(r2>l.pos.w*l.pos.w) continue; vec3 L=d*inversesqrt(r2); float att=sq(1.-sq(r2/(l.pos.w*l.pos.w)))/(r2+(l.dir.w>.5?250.:1.)); if(l.dir.w>.5) att*=smoothstep(0.,1.,r2/900.+.02); if(l.dir.w>-1.5) att*=smoothstep(l.dir.w,l.col.w,dot(-L,l.dir.xyz)); if(att>1e-5) o+=l.col.rgb*att*brdf(N,f0,dif,L,V,nv,a); }
#endif
  return o;
}
vec3 skyIrr(vec3 N){ return textureLod(uSky,N,misc.y-1.4).rgb; }
vec3 envSpec(vec3 R,float rough){ return textureLod(uSky,R,rough*(misc.y-1.)).rgb; }
vec3 shade(Surf s,vec3 P,vec3 V){
  // Rain: everything facing up gets darker and glossier
  float up=smoothstep(.2,.9,s.N.y)*wet.x; s.alb*=1.-.38*up; s.rough=mix(s.rough,.24,up*.8);
  vec3 f0=mix(vec3(.04),s.alb,s.metal), dif=s.alb*(1.-s.metal); float nv=max(dot(s.N,V),.02), a=max(s.rough*s.rough,.012);
  vec3 amb=(mix(hemiG.rgb,hemiS.rgb,s.N.y*.5+.5)*(1.05/PI)+skyIrr(s.N)*.62*s.envI)*s.ao+moonDir.w*vec3(.12,.13,.22)*(s.N.y*.3+.7)*s.ao;
  vec3 c=dif*amb+s.emis; vec3 R=reflect(-V,s.N); float so=sat(pow(nv+s.ao,exp2(-16.*s.rough-1.))-1.+s.ao); c+=envSpec(R,s.rough)*envBRDF(f0,s.rough,nv)*(.62*s.envI*so);
  float nl=dot(s.N,lightDir.xyz); if(lightCol.w>0.){ if(nl>0.||s.trans>0.){ float sh=shadowAt(P,s.N,sat(nl)); if(nl>0.) c+=lightCol.rgb*sh*brdf(s.N,f0,dif,lightDir.xyz,V,nv,a); if(s.trans>0.) c+=dif*lightCol.rgb*sh*s.trans*(.05+.30*pow(sat(dot(-V,lightDir.xyz)),4.))/PI*(1.-.6*sat(nl)); } }
  return c+localLights(P,s.N,V,f0,dif,nv,a);
}
