import { Color, Vector3, Vector4 } from 'three';
import type { MeshStandardMaterial, Texture } from 'three';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';
import { CUT, RIVER_SHAFT, SHAFT, SHAFT_GROUND_Y, STRENGTHENED } from '../../../model/layout';
import { THEME } from '../../../theme';
import { GROUND_LOOK } from './finishes';
import { BORE } from './solids';

export type Variant = 'CUT' | 'CAP' | 'SURFACE' | 'WATER' | 'RSHAFT';

export interface GroundUniforms {
  readonly uNoise: { value: Texture | null };
  readonly uGrain: { value: Texture | null };
  readonly uOff: { value: Vector3 };
  readonly uCap: { value: Vector3 };
  readonly uRun: { value: Vector4 };
  readonly uFace: { value: Vector4 };
  readonly uLook: { value: Vector4 };
  readonly uSoil: { value: Color };
}

const WALL_M = 1.2;
const DIAGRAM_TINT = '#e2e8ee';
const LAMP_TINT = '#ffdcb0';
const f = (value: number) => glslFloat(value, 3);
const rgb = (hex: string, scale = 1) => {
  const { r, g, b } = new Color(hex).multiplyScalar(scale);
  return `vec3(${f(r)},${f(g)},${f(b)})`;
};

export const PIT = { half: SHAFT.halfWidth + SHAFT.wallThickness, floor: CUT.faceFloorY } as const;
const PIT_END = SHAFT.length + SHAFT.wallThickness;
const SHAFT_R = RIVER_SHAFT.diameter / 2;
const LOOK = GROUND_LOOK;

export function groundUniforms(): GroundUniforms {
  return {
    uNoise: { value: null },
    uGrain: { value: null },
    uOff: { value: new Vector3() },
    uCap: { value: new Vector3() },
    uRun: { value: new Vector4() },
    uFace: { value: new Vector4() },
    uLook: { value: new Vector4() },
    uSoil: { value: new Color() },
  };
}

const VERTEX_HEAD = `uniform vec3 uOff;
uniform vec3 uCap;
varying vec3 vP;
varying vec3 vQ;`;

const VERTEX = `vP=transformed;
#ifdef WORLD
vP -=uOff;
#endif
#ifdef CAP
vP+=uCap;
#endif
vQ=objectNormal;`;

const FRAGMENT_HEAD = `uniform sampler2D uNoise;
uniform sampler2D uGrain;
uniform vec3 uOff;
uniform vec4 uRun;
uniform vec4 uFace;
uniform vec4 uLook;
uniform vec3 uSoil;
varying vec3 vP;
varying vec3 vQ;
vec4 gT(vec2 p){return texture2D(uNoise,p);}
vec4 gG(vec2 p){return texture2D(uGrain,p);}
float gL(float y,float at,float w){return smoothstep(at-w,at+w,y);}`;

const START = `vec3 gp=vP;
vec3 gw=vP+uOff;
vec3 gn=abs(normalize(vQ));
float gr=length(vec2(gp.x,gp.z-uRun.x+${f(RIVER_SHAFT.distance)}));
if(gp.z>uRun.w)discard;
#ifdef RSHAFT
if(uFace.w>.5&&gp.x>0.&&gp.y>${f(CUT.floorY)})discard;
if(uFace.w>1.5&&gp.z>${f(CUT.faceZ)}&&gp.y>${f(CUT.faceFloorY)})discard;
#else
#ifndef CAP
if(abs(gp.x)<${f(PIT.half)}&&gp.z>uRun.x - ${f(SHAFT.wallThickness)}&&gp.z<uRun.x+${f(PIT_END)}&&gp.y>${f(PIT.floor)})discard;
#endif
if(gr<${f(SHAFT_R)}&&gw.y>${f(RIVER_SHAFT.bottomY)})discard;
#endif
float gs=mix(1.,.03,uRun.z);
vec2 gf=gn.y>.7?vec2(gw.z*gs,gp.x):vec2(gn.x>gn.z?gw.z*gs:gp.x,gw.y);
vec4 gA=gT(gf*.16);
vec4 gB=gT(gf*.013);
vec4 gq=gG(gf*.3);
float gg=gq.r+gG(gf*1.7).b-1.;
float gwet=0.;
float gh=0.;
vec3 gc=vec3(1.);
vec3 gE=vec3(0.);`;

const LAYERS = `vec4 gC=gT(vec2(gf.x*.0015,gw.y*.02));
float gy=gw.y+(gT(vec2(gf.x*.0009,.37)).r-.5)*5.+(gB.b-.5)*.8+(gA.r-.5)*.2+gg*.03;
float gaa=fwidth(gy)+.02;
float gd=gL(gy,-35.,gaa);
float gu=gL(gy,-6.,gaa);
float gbz=gy*mix(mix(.4,.55,gd),.7,gu)+((gB.r-.5)*1.2+(gA.g-.5)*.2)*step(gn.y,.7);
float gbi=floor(gbz);
float gbw=fwidth(gbz);
float gbt=mix(fract(sin(gbi*91.7)*437.5),fract(sin(gbi*91.7+91.7)*437.5),smoothstep(1.-gbw,1.,fract(gbz)));
float gpt=(1.-smoothstep(0.,.06+gbw,fract(gbz)))*(1.-smoothstep(.15,.5,gbw))*step(gn.y,.7);
float glens=.65*step(.8,gbt)*gL(gB.g,.5,.12)*gd*(1.-gu);
vec3 gsilt=mix(${rgb(LOOK.silt)}*(.86+.26*gbt),${rgb(LOOK.lens)}*(.92+.16*gA.r),glens);
vec3 gsoil=mix(uSoil,vec3(dot(uSoil,vec3(.3,.4,.3))),.55*step(.62,gbt))*(.72+.56*gbt);
vec3 gcr=${rgb(LOOK.crust)}*(.76+.46*gA.b)*(.86+.28*gq.b);
gc=mix(mix(gsoil,gsilt,gd),gcr,gu);
gc*=(.88+.24*gB.g)*(.86+.28*gC.b)*(1.-.3*gpt);
float gk=gG(gf*.45+.37).g;
float gcl=smoothstep(.8,.84,gk)*mix(mix(.4+.6*uLook.y,.5,gd),.9,gu);
gc=mix(gc,mix(gc*(.5+4.*(gk-.8)),${rgb(LOOK.shell)},step(.6,gA.g)),gcl);
gc*=1.+gg*mix(.55,.32,gd);
gh=gg*.008+gcl*.02+glens*.02-gpt*.015;
float gst=smoothstep(.6,.75,gG(vec2(gf.x*.02,gy*.0015)).r)*smoothstep(.4,.6,gC.r)*step(gn.y,.7);
gwet=clamp(.7*smoothstep(.7,.82,gC.g)+.75*step(gbt,.14)*step(gn.y,.7)*(1.-gu)+smoothstep(1.2,.2,abs(gy+34.))*(.6+.4*gA.g)+.7*smoothstep(1.,.2,abs(gy+6.8))+gst*(smoothstep(-47.,-35.,gy)*step(gy,-34.)+smoothstep(-17.,-7.,gy)*step(gy,-6.5)),0.,1.);
gc*=1.-.5*gwet;
if(abs(gp.x)<${f(STRENGTHENED.halfWidth)}&&abs(gp.y)<${f(STRENGTHENED.halfHeight)}&&gp.z>uRun.x - ${f(STRENGTHENED.fromD)}&&gp.z<uRun.x - ${f(SHAFT.wallThickness)}){
  gc=${rgb(THEME.strengthened)}*(.9+.14*gA.r)*(1.+gg*.2);
  gwet=0.;
  gh=gg*.004;
}
if(gn.z>.9&&gp.z>-1.)gc=mix(gc,${rgb(THEME.slurry)},.55*(1.-smoothstep(0.,.5,length(gp.xy)- ${f(BORE)})));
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

const LIGHT = `float gR=max(length(gp.xy)- ${f(BORE)},0.);
float glamp=exp(-.2*length(vec2(gR,max(gp.z-3.,0.)+.5*max(-10.-gp.z,0.))));
gc*=1. - ${f(LOOK.dim)}*smoothstep(1.,24.,length(vec2(gR,max(gp.z-4.,0.)+max(-130.-gp.z,0.))))*(1.-uLook.x);
gE=${rgb(LAMP_TINT, LOOK.lamp)}*glamp*(1.-.6*uLook.x)+${rgb(DIAGRAM_TINT, LOOK.diagram)}*uLook.x*(1.-.7*smoothstep(-10.,-150.,gw.y))*(1.-.45*step(.7,gn.y));`;

const CAP = `if(abs(gp.x)<${f(PIT.half)}&&gp.y>${f(PIT.floor)}){
  gc=${rgb(THEME.shaftConcrete)}*(.86+.14*gq.r)*(.94+.1*gA.g);
  gwet=0.;
  gh=gg*.002;
}
gc*=mix(.42,1.,smoothstep(-40.,${f(SHAFT_GROUND_Y)},gp.y));`;

const SURFACE = `gc=mix(${rgb(LOOK.grass)},${rgb(LOOK.hay)},gL(gT(gf*.004).g,.5,.05))*(.8+.4*gA.r);
gc=mix(gc,${rgb(LOOK.crust)}*(.8+.3*gA.b),.8*gL(gT(gf*.011).b,.66,.03));
gc*=(.9+.2*gB.g)*(1.+gg*.3);
if(gw.y<-.3)gc=${rgb(LOOK.silt, 0.7)}*(.82+.3*gA.r);`;

const SHAFT_WALL = `if(gr<${f(SHAFT_R + WALL_M)}&&gw.y>${f(RIVER_SHAFT.bottomY - WALL_M)})gc=${rgb(THEME.shaftConcrete)}*(.9+.1*gA.g);`;

const WATER = `float gd=clamp(-gw.y/15.,0.,1.);
gc=gn.y>.7?${rgb(THEME.riverSurface)}*(.92+.16*gB.b):mix(${rgb(THEME.riverSurface, 0.85)},${rgb(THEME.water, 0.6)},gd)*(.94+.12*gB.b);
gc=mix(gc,${rgb(THEME.riverSurface, 1.3)},(1.-gn.y)*smoothstep(-.6,0.,gw.y)*.6);
float gpl=uFace.y*exp(-pow((gp.z-10.)/(2.5+.7*max(gw.y+15.,0.)),2.))*(gn.y>.7?exp(-pow(gp.x/22.,2.)):1.);
gc=mix(gc,${rgb(THEME.slurry)},clamp(gpl*1.5,0.,.9));`;

const COLOR = `#ifdef CUT
${LAYERS}
${SHAFT_WALL}
gc*=1.-.6*smoothstep(-30.,-220.,gw.y);
#ifdef CAP
${CAP}
#else
${LIGHT}
#endif
#endif
#ifdef SURFACE
${SURFACE}
${SHAFT_WALL}
#endif
#ifdef WATER
${WATER}
#endif
#ifdef RSHAFT
gc=vec3(.9+.15*gB.g);
#endif
diffuseColor.rgb*=gc;`;

const ROUGHNESS = `roughnessFactor*=1.-.5*gwet;
#ifdef WATER
if(gn.y<.7)roughnessFactor=.5;
#endif`;

const NORMAL = `#ifdef WATER
if(gn.y>.7){
  vec2 gv=(gT(gw.xz*.003+uRun.y*vec2(.002,.001)).rg-.5)*.3+.06*vec2(sin(gw.z*.23+gw.x*.05+uRun.y*1.3),sin(gw.x*.19-gw.z*.04+uRun.y));
  normal=normalize(normal+mat3(viewMatrix)*vec3(gv.x,0.,gv.y));
}
#endif
#ifdef CUT
vec3 gx=dFdx(-vViewPosition),gz=dFdy(-vViewPosition);
vec3 g1=cross(gz,normal),g2=cross(normal,gx);
float gdt=dot(gx,g1)*faceDirection;
normal=normalize(abs(gdt)*normal-sign(gdt)*(dFdx(gh)*g1+dFdy(gh)*g2));
#endif`;

function inject(source: string, anchor: string, addition: string): string {
  if (!source.includes(anchor)) throw new Error(`shader anchor missing: ${anchor}`);
  return source.replace(anchor, `${anchor}\n${addition}`);
}

export function groundPatch<M extends MeshStandardMaterial>(
  material: M,
  uniforms: GroundUniforms,
  variant: Variant,
): M {
  const defines: Record<string, string> = { [variant]: '' };
  if (variant === 'CAP') defines.CUT = '';
  if (variant === 'RSHAFT') defines.WORLD = '';
  material.defines = { ...material.defines, ...defines };
  return chainShaderPatch(material, `world-${variant}`, (shader) => {
    Object.assign(shader.uniforms, uniforms);
    const vertex = inject(shader.vertexShader, '#include <common>', VERTEX_HEAD);
    shader.vertexShader = inject(vertex, '#include <begin_vertex>', VERTEX);
    let fragment = inject(shader.fragmentShader, '#include <common>', FRAGMENT_HEAD);
    fragment = inject(fragment, '#include <clipping_planes_fragment>', START);
    fragment = inject(fragment, '#include <color_fragment>', COLOR);
    fragment = inject(fragment, '#include <roughnessmap_fragment>', ROUGHNESS);
    fragment = inject(fragment, '#include <normal_fragment_maps>', NORMAL);
    shader.fragmentShader = inject(
      fragment,
      '#include <emissivemap_fragment>',
      'totalEmissiveRadiance += diffuseColor.rgb * gE;',
    );
  });
}
