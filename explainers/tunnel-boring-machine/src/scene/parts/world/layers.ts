import { Color } from 'three';
import { glslFloat } from '@core/scene/shaderPatch';
import { SHAFT, STRENGTHENED } from '../../../model/layout';
import { THEME } from '../../../theme';
import { GROUND_LOOK } from './finishes';
import { BORE } from './solids';

const LOOK = GROUND_LOOK;
const CONTACTS = [-35, -6] as const;
const BED = { wetBelow: 0.5, mud: 1.3, soil: 0.9, rim: 0.12 } as const;
const QUIET_M = [1.2, 4] as const;
const QUIET_SHARE = 0.8;
export const f = (value: number) => glslFloat(value, 3);
export const rgb = (hex: string, scale = 1) => {
  const { r, g, b } = new Color(hex).multiplyScalar(scale);
  return `vec3(${f(r)},${f(g)},${f(b)})`;
};

const BEDS = `float gcalm=1.-.8*gnear*gblur;
float gy=gw.y+(gT(vec2(gf.x*.0009,.37)).r-.5)*5.+((gB.b-.5)*.8+(gA.r-.5)*.2+gg*.03)*gcalm;
float gaa=fwidth(gy)+.02;
float gd=gL(gy,${f(CONTACTS[0])},gaa);
float gu=gL(gy,${f(CONTACTS[1])},gaa);
float gside=step(gn.y,.7);
float gbz=gy*mix(mix(.4,.55,gd),.7,gu)+((gB.r-.5)*1.2+(gA.g-.5)*.2)*gside*gcalm;
float gbi=floor(gbz);
float gbw=fwidth(gbz);
float gbt=mix(fract(sin(gbi*91.7)*437.5),fract(sin(gbi*91.7+91.7)*437.5),smoothstep(1.-gbw,1.,fract(gbz)));
float gpt=(1.-smoothstep(0.,.06+gbw,fract(gbz)))*(1.-smoothstep(.15,.5,gbw))*gside;
float gcon=0.;
${CONTACTS.map((at) => `gcon=max(gcon,1.-smoothstep(0.,gaa*1.6,abs(gy-(${f(at)}))));`).join('\n')}
float glz=gy*6.5+(gA.g-.5)*.5;
float glw=fwidth(glz);
float glam=smoothstep(.55,1.,abs(fract(glz)*2.-1.))*(1.-smoothstep(.25,.7,glw))*gside;`;

const TONES = `float glens=.65*step(.8,gbt)*gL(gB.g,.5,.12)*gd*(1.-gu);
vec3 gsilt=mix(${rgb(LOOK.silt)}*(.86+.26*gbt),${rgb(LOOK.lens)}*(.92+.16*gA.r),glens);
vec3 gsoil=mix(uSoil,vec3(dot(uSoil,vec3(.3,.4,.3))),.55*step(.62,gbt))*(.72+.56*gbt);
vec3 gcr=${rgb(LOOK.crust)}*(.8+.36*gA.b)*(.9+.2*gq.b);
gc=mix(mix(gsoil,gsilt,gd),gcr,gu);
gc*=(.9+.2*gB.g)*(.88+.24*gC.b)*(1.-.3*gpt)*(1.-.28*gcon*gside)*(1.-.07*glam);
float gk=gq.g;
float gcl=smoothstep(.84,.88,gk)*mix(mix(.3+.5*uLook.y,.4,gd),.7,gu)*mix(1.,.35,gnear);
gc=mix(gc,mix(gc*.78,mix(gc*1.2,${rgb(LOOK.shell)},.35),step(.6,gA.g)),gcl);
gc*=1.+gg*mix(mix(.4,.24,gd),.14,gnear);
gh=gg*mix(.006,.0018,gnear)+gcl*.01+(glens*.02-gpt*.015)*(1.-.75*gnear)+glam*.004;
float gst=smoothstep(.6,.75,gSt.r)*smoothstep(.4,.6,gC.r)*gside;
gwet=clamp(.7*smoothstep(.7,.82,gC.g)+.75*step(gbt,.14)*gside*(1.-gu)+smoothstep(1.2,.2,abs(gy+34.))*(.6+.4*gA.g)+.7*smoothstep(1.,.2,abs(gy+6.8))+gst*(smoothstep(-47.,-35.,gy)*step(gy,-34.)+smoothstep(-17.,-7.,gy)*step(gy,-6.5)),0.,1.);
gc*=1.-.5*gwet;
if(gn.y>.7)gc=mix(gc,mix(uSoil,${rgb(LOOK.silt)},gd)*(.86+.12*gB.g),gfar)*mix(1.,.45,gfar*smoothstep(4.,220.,gp.x));`;

const BANDS = `#ifdef BANDS
float gdep=vTop-gp.y;
float gbed=step(vTop+uOff.y,${f(BED.wetBelow)});
float gdw=fwidth(gdep)+.01;
float gthick=mix(${f(BED.soil)},${f(BED.mud)},gbed);
float gband=(1.-smoothstep(gthick-gdw,gthick+gdw,gdep))*step(-.5,gdep)*gside;
gc=mix(gc,mix(${rgb(LOOK.crust, 0.62)},${rgb(LOOK.silt, 0.5)},gbed)*(.9+.2*gB.g),gband);
gc=mix(gc,mix(${rgb(LOOK.grass)},${rgb(LOOK.lens, 1.15)},gbed),(1.-smoothstep(gdw,gdw*2.+${f(BED.rim)},gdep))*step(-.5,gdep)*gside);
gwet=max(gwet,gband*gbed);
#endif`;

const BLOCK = `if(abs(gp.x)<${f(STRENGTHENED.halfWidth)}&&abs(gp.y)<${f(STRENGTHENED.halfHeight)}&&gp.z>uRun.x - ${f(STRENGTHENED.fromD)}&&gp.z<uRun.x - ${f(SHAFT.wallThickness)}){
  gc=${rgb(THEME.strengthened)}*(.9+.14*gA.r)*(1.+gg*.2);
  gwet=0.;
  gh=gg*.004;
}`;

const FACE = `if(gn.z>.9&&gp.z>-1.)gc=mix(gc,${rgb(THEME.slurry)},.55*(1.-smoothstep(0.,.5,length(gp.xy)- ${f(BORE)})));
float gface=step(.9,gn.x)*step(-.01,gp.x)*step(${f(BORE - 0.2)},gp.y)*step(gp.y,uFace.z+.3);
float gt=clamp((gp.y - ${f(BORE)})/max(uFace.z - ${f(BORE)},1.),0.,1.);
float gfw=mix(1.,3.,gt)*(.4+.6*uFace.x);
float gfun=gface*smoothstep(0.,.15,uFace.x)*(1.-smoothstep(gfw*.5,gfw,abs(gp.z+.5+2.5*gt)));
gc=mix(gc,${rgb(LOOK.lens, 0.7)}*(.5+.9*gT(vec2(gp.z*.25,gp.y*.05+uRun.y*.3)).r),gfun);
float gcz=mix(.5,10.,sqrt(gt))+(gT(vec2(gp.y*.03,.71)).g-.5)*2.5;
float gcd=abs(gp.z-gcz);
float gbl=gface*uFace.y;
gc=mix(gc,${rgb(THEME.slurry)},gbl*.6*(1.-smoothstep(.2,2.4,gcd)));
gc=mix(gc,vec3(.015),gbl*(1.-smoothstep(.1,.3,gcd)));`;

const QUIET = `float gquiet=gnear*(1.-smoothstep(${f(QUIET_M[0])},${f(QUIET_M[1])},length(gp.xy)- ${f(BORE)}))*gside;
gc=mix(gc,uSoil*(.5+.1*gA.r+.08*gq.r),gquiet*${f(QUIET_SHARE)});
gh*=1.-.8*gquiet;`;

export const LAYERS = `vec4 gC=gT(vec2(gf.x*.0015,gw.y*.02));
${BEDS}
${TONES}
${QUIET}
${BANDS}
${BLOCK}
${FACE}`;
