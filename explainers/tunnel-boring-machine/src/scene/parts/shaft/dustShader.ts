import { PORTAL } from '../../../model/layout';

const RING_SQ = ((PORTAL.diameter / 2) ** 2).toFixed(3);
const RING = (PORTAL.diameter / 2).toFixed(3);

export const DUST_VERTEX = `#include <common>
#include <clipping_planes_pars_vertex>
uniform float uPhase,uTrickle,uStretch;uniform vec3 uWind,uSun;uniform vec4 uBox;
attribute vec4 aA,aB,aC,aD,aE;
varying vec4 vLook;varying vec3 vMisc,vPos;varying vec2 vUv,vSun;
float rnd(float n){return fract(sin(n*12.9898+4.1414)*43758.5453);}
void main(){
float kind=floor(aD.w/8.),cell=mod(aD.w,4.),t=uPhase-aA.w,gate=1.,life=aB.w;vec3 o=aA.xyz;
if(aC.z>0.){float n=floor(t/aC.z);t=t<0.||uPhase>aC.w?-1.:t-n*aC.z;float k=aE.w+n*7.13;
gate=step(rnd(k),.12+.88*uTrickle);o.x+=(rnd(k+3.7)-.5)*.45;life*=.7+.6*rnd(k+5.3);}
float u=max(t,0.),d=max(aC.x,.01),e=exp(-d*u),drag=step(.011,aC.x),puff=step(1.5,kind);
vec3 g=vec3(0.,aC.y,0.),vt=g/d;
vec3 p=o+mix(aB.xyz*u+.5*g*u*u,vt*u+(aB.xyz-vt)*(1.-e)/d,drag)+uWind*u*puff;
vec3 v=mix(aB.xyz+g*u,vt+(aB.xyz-vt)*e,drag)+uWind*puff;
float s=mix(aD.x,aD.y,1.-exp(-3.*u/life));
float inRing=step(p.z,.15)*step(abs(p.x),${RING});
float lo=mix(uBox.w,-sqrt(max(${RING_SQ}-p.x*p.x,0.)),inRing);
float a=step(0.,t)*step(t,life)*gate*aD.z*smoothstep(0.,mix(.04,.3+.03*life,puff),u)*(1.-smoothstep(mix(.4,.35,puff)*life,life,u));
if(puff<.5&&p.y<lo)a=0.;
vec3 cr=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),cu=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
float w=.5*s*aE.x;
p=mix(p,clamp(p,vec3(-uBox.x+.7*w,uBox.w+.32*s*abs(cu.y),.3),vec3(uBox.x-.7*w,uBox.y+4.,uBox.z-.3*s)),puff);
vec3 sv=normalize((viewMatrix*vec4(uSun,0.)).xyz);
vec2 q,sd=normalize(sv.xy+vec2(0.,1e-4));
if(puff>.5){
float an=aE.y+(rnd(aE.w)-.5)*.3*u;mat2 rot=mat2(cos(an),sin(an),-sin(an),cos(an));
q=position.xy*s*vec2(aE.x,1.);vUv=rot*position.xy+.5;vSun=rot*(sd/vec2(aE.x,1.))*.085;
}else{
vec2 vv=(viewMatrix*vec4(v,0.)).xy;float sp=length(vv);vec2 dir=sp>1e-4?vv/sp:vec2(0.,-1.);
float len=max(s*mix(1.,3.,kind),sp*mix(.035,uStretch,kind));
q=dir*(position.y-.42)*len+vec2(dir.y,-dir.x)*position.x*s;vUv=position.xy;vSun=sd;
}
vLook=vec4(a,kind,aE.z,0.);vPos=p+q.x*cr+q.y*cu;
vMisc=vec3(.5+.5*sv.z,mod(cell,2.),floor(cell/2.));
vec4 mvPosition=modelViewMatrix*vec4(p,1.);mvPosition.xy+=q*step(.003,a);
gl_Position=projectionMatrix*mvPosition;
#include <clipping_planes_vertex>
}`;

export const DUST_FRAGMENT = `#include <common>
#include <clipping_planes_pars_fragment>
uniform sampler2D uMap;uniform vec3 uLit,uShade,uSky,uGrain,uSun;uniform vec2 uWall;uniform float uFloor,uClearY;
varying vec4 vLook;varying vec3 vMisc,vPos;varying vec2 vUv,vSun;
float dens(vec2 uv){return texture2D(uMap,(clamp(uv,.02,.98)+vMisc.yz)*.5).r*(1.-smoothstep(.38,.5,length(uv-.5)));}
float sunlit(vec3 p){float k=(uWall.x-p.x*sign(uSun.x))/max(abs(uSun.x),.05);return smoothstep(-2.5,2.5,p.y+k*uSun.y-uWall.y);}
void main(){
#include <clipping_planes_fragment>
float kind=vLook.y,h=smoothstep(uFloor+.3,uFloor+14.,vPos.y),sun=sunlit(vPos),body=mix(.22,1.,pow(h,.8)),a;
vec3 amb=uShade*(.6+.4*body)+uSky*(.1+.15*h),c;
if(kind>1.5){
float d=dens(vUv);
#ifdef CHEAP
float ds=d*.8;
#else
float ds=dens(vUv+vSun);
#endif
float sh=smoothstep(0.,.8,ds)*(.5+.5*d);
float lit=sun*(1.-mix(.7,.4,vMisc.x)*sh)*body*vLook.z;
c=mix(amb*(1.-.35*sh),uLit,clamp(lit,0.,1.))+uLit*sun*(1.-vMisc.x)*.5*(1.-d)*(1.-sh);
float f=uClearY+6.*d-3.;
a=vLook.x*smoothstep(.02,.7,d)*(1.-smoothstep(f-2.5,f+2.5,vPos.y));
}else if(kind>.5){
float across=1.-smoothstep(.06,.5,abs(vUv.x)),along=smoothstep(-.5,.1,vUv.y)*(1.-smoothstep(.15,.5,vUv.y));
a=vLook.x*across*across*along*(.55+.45*sun);c=mix(amb,uLit,sun*(.6+.4*h)*vLook.z);
}else{
a=vLook.x*(1.-smoothstep(.22,.5,length(vUv)));c=uGrain*(.7+.3*sun+.3*h);
}
if(a<.003)discard;
gl_FragColor=vec4(c,min(a,.95));
#include <colorspace_fragment>
}`;
