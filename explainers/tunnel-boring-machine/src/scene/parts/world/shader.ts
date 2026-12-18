import { Color, Vector3, Vector4 } from 'three';
import type { MeshStandardMaterial, Texture } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { CUT, RIVER_SHAFT, SHAFT, SHAFT_GROUND_Y } from '../../../model/layout';
import { THEME } from '../../../theme';
import { GROUND_LOOK } from './finishes';
import { LAYERS, f, rgb } from './layers';
import { TOP_ATTRIBUTE } from './sheet';
import { BORE } from './solids';
import { GRAIN_SIZE, NOISE_SIZE } from './textures';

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
const WATER_DIAGRAM = 0.7;
const LAMP_TINT = '#ffdcb0';
const BORE_SHADE = 0.12;

export const PIT = { half: SHAFT.halfWidth + SHAFT.wallThickness, floor: CUT.faceFloorY } as const;
const PIT_END = SHAFT.length + SHAFT.wallThickness;
const SHAFT_R = RIVER_SHAFT.diameter / 2;
const LOOK = GROUND_LOOK;
const NEAR = { from: 6, to: 30 } as const;
const FAR = { from: 60, to: 200 } as const;
const BLUR = { fine: 7, broad: 5, grain: 8 } as const;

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
varying vec3 vQ;
#ifdef BANDS
attribute float ${TOP_ATTRIBUTE};
varying float vTop;
#endif`;

const VERTEX = `vP=transformed;
#ifdef WORLD
vP -=uOff;
#endif
#ifdef CAP
vP+=uCap;
#endif
vQ=objectNormal;
#ifdef BANDS
vTop=${TOP_ATTRIBUTE};
#endif`;

const FRAGMENT_HEAD = `uniform sampler2D uNoise;
uniform sampler2D uGrain;
uniform vec3 uOff;
uniform vec4 uRun;
uniform vec4 uFace;
uniform vec4 uLook;
uniform vec3 uSoil;
varying vec3 vP;
varying vec3 vQ;
#ifdef BANDS
varying float vTop;
#endif
vec4 gT(vec2 p){return texture2D(uNoise,p);}
#ifdef SOFT
vec4 gT(vec2 p,float l){return l>0.?textureLod(uNoise,p,l):texture2D(uNoise,p);}
vec4 gG(vec2 p,float l){return l>0.?textureLod(uGrain,p,l):texture2D(uGrain,p);}
#else
float gLod(vec2 p,float size,float l){vec2 x=dFdx(p)*size,y=dFdy(p)*size;return max(.5*log2(max(dot(x,x),dot(y,y))),l);}
vec4 gT(vec2 p,float l){return textureLod(uNoise,p,gLod(p,${f(NOISE_SIZE)},l));}
vec4 gG(vec2 p,float l){return textureLod(uGrain,p,gLod(p,${f(GRAIN_SIZE)},l));}
#endif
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
float gview=length(vViewPosition);
float gnear=1.-smoothstep(${f(NEAR.from)},${f(NEAR.to)},gview);
float gfar=smoothstep(${f(FAR.from)},${f(FAR.to)},gview);
float gblur=uRun.z;
vec2 gf=gn.y>.7?vec2(gw.z,gp.x):vec2(gn.x>gn.z?gw.z:gp.x,gw.y);
vec4 gA=gT(gf*.16,gblur*${f(BLUR.fine)});
vec4 gB=gT(gf*.013,gblur*${f(BLUR.broad)});
#ifdef SOFT
vec4 gq=vec4(.5);
vec4 gSt=vec4(0.);
float gg=0.;
#else
vec4 gq=gG(gf*.3,gblur*${f(BLUR.grain)});
vec4 gSt=gG(vec2(gf.x*.02,gw.y*.0015),gblur*${f(BLUR.grain)});
float gg=gq.r+gG(gf*1.7,gblur*${f(BLUR.grain)}).b-1.;
#endif
float gwet=0.;
float gh=0.;
vec3 gc=vec3(1.);
vec3 gE=vec3(0.);`;

const LIGHT = `float gR=max(length(gp.xy)- ${f(BORE)},0.);
gc*=mix(${f(BORE_SHADE)},1.,smoothstep(.004,.02,gR));
float glamp=exp(-.2*length(vec2(gR,max(gp.z-3.,0.)+.5*max(-10.-gp.z,0.))));
gc*=1. - ${f(LOOK.dim)}*smoothstep(1.,24.,length(vec2(gR,max(gp.z-4.,0.)+max(-130.-gp.z,0.))))*(1.-uLook.x);
gE=${rgb(LAMP_TINT, LOOK.lamp)}*glamp*(1.-.6*uLook.x)*(1.-.7*gquiet)+${rgb(DIAGRAM_TINT, LOOK.diagram)}*uLook.x*(1.-.7*smoothstep(-10.,-150.,gw.y))*(1.-.45*step(.7,gn.y));`;

const CAP = `if(abs(gp.x)<${f(PIT.half)}&&gp.y>${f(PIT.floor)}){
  gc=${rgb(THEME.shaftConcrete)}*(.86+.14*gq.r)*(.94+.1*gA.g);
  gwet=0.;
  gh=gg*.002;
}
gc*=mix(.42,1.,smoothstep(-40.,${f(SHAFT_GROUND_Y)},gp.y));`;

const SURFACE = `gc=mix(${rgb(LOOK.grass)},${rgb(LOOK.hay)},gL(gT(gf*.004).g,.5,mix(.05,.14,gfar)))*(.8+.4*gA.r);
gc=mix(gc,${rgb(LOOK.crust)}*(.8+.3*gA.b),mix(.8,.3,gfar)*gL(gT(gf*.011).b,.66,mix(.03,.12,gfar)));
gc*=(.9+.2*gB.g)*(1.+gg*.3);
if(gw.y<-.3)gc=${rgb(LOOK.silt, 0.7)}*(.82+.3*gA.r);`;

const SHAFT_WALL = `if(gr<${f(SHAFT_R + WALL_M)}&&gw.y>${f(RIVER_SHAFT.bottomY - WALL_M)})gc=${rgb(THEME.shaftConcrete)}*(.9+.1*gA.g);`;

const WATER = `float gd=clamp(-gw.y/15.,0.,1.);
gc=gn.y>.7?${rgb(THEME.riverSurface)}*(.92+.16*gB.b):mix(${rgb(LOOK.riverTop)},${rgb(LOOK.riverDeep)},gd)*(.94+.12*gB.b);
gE=${rgb(DIAGRAM_TINT, LOOK.diagram * WATER_DIAGRAM)}*uLook.x*step(gn.y,.7);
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
#if defined(CUT)&&!defined(SOFT)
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
  software = false,
): M {
  const defines: Record<string, string> = { [variant]: '' };
  if (software) defines.SOFT = '';
  if (variant === 'CUT') defines.BANDS = '';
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
