import { Color } from 'three';
import type { MeshStandardMaterial } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { CUT } from '../../../model/layout';
import { THEME } from '../../../theme';
import { ARM_STEP } from './head';

export interface MudUniforms {
  readonly uMud: { value: number };
  readonly uFlow: { value: number };
  readonly uDay: { value: number };
}

export type MudVariant = 'plain' | 'head' | 'skin';
type Patch = readonly [anchor: string, addition: string, swap?: boolean];

const STEP = ARM_STEP.toFixed(5);
const POOL_K = ((2 * Math.PI) / 6).toFixed(4);

function vec3Of(hex: string, scale = 1): string {
  const colour = new Color(hex).multiplyScalar(scale);
  return `vec3(${colour.r.toFixed(3)},${colour.g.toFixed(3)},${colour.b.toFixed(3)})`;
}

const VERTEX: readonly Patch[] = [
  ['#include <common>', 'varying vec3 vMudAt,vMudN;'],
  [
    '#include <begin_vertex>',
    `vec4 qa=vec4(transformed,1.);
#ifdef USE_INSTANCING
qa=instanceMatrix*qa;
#endif
vMudAt=qa.xyz;vMudN=objectNormal;`,
  ],
];

const HEAD = `varying vec3 vMudAt,vMudN;uniform float uMud,uFlow,uDay;
float qh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float qn(vec2 p){vec2 i=floor(p),u=fract(p);u*=u*(3.-2.*u);return mix(mix(qh(i),qh(i+vec2(1,0)),u.x),mix(qh(i+vec2(0,1)),qh(i+1.),u.x),u.y);}
float qc(vec2 p){vec2 i=floor(p),f=fract(p);float a=8.,b=8.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);float d=length(g+vec2(qh(i+g),qh(i+g+17.))-f);b=min(max(d,a),b);a=min(d,a);}return b-a;}`;

const CORNER = `float qa=atan(vMudAt.y,vMudAt.x)/${STEP},qk=floor(qa+.5),qr=length(vMudAt.xy),qs=abs(qa-qk)*${STEP}*qr-(mod(qk,2.)<.5?.5:.3);
float corner=step(vMudAt.z,-.33)*max(1.-smoothstep(0.,.26,abs(qs)),smoothstep(6.3,6.9,qr)*step(qr,6.97));
vec2 qp=mat2(.8,-.6,.6,.8)*mudP;
float chip=smoothstep(.7,.78,qn(qp*9.)*.7+qn(qp*23.)*.3)*(.8-.6*vColor.b),relief=.8+.35*smoothstep(-.45,-.3,vMudAt.z);`;

function colourChunk(baseHex: string, head: boolean): string {
  const base = new Color(baseHex);
  const luma = base.r * 0.2126 + base.g * 0.7152 + base.b * 0.0722;
  return `vec2 mudP=vMudAt.xy+vMudAt.z*vec2(.71,-.53);
float mudN=qn(mudP*1.3)*.55+qn(mudP*4.7+9.)*.3+qn(mudP*17.)*.15,lump=qn(mudP*3.1+2.)*.6+qn(mudP*7.3)*.4;
float crack=(1.-smoothstep(.015,.05,qc(mudP*2.4)))*smoothstep(.35,.6,qn(mudP*.9+7.))*smoothstep(.3,.5,lump),grime=smoothstep(.25,.75,qn(mudP*.7+3.));
${head ? CORNER : 'float corner=0.,chip=0.,relief=1.;'}
float dimK=dot(diffuse,vec3(.2126,.7152,.0722))/${luma.toFixed(4)},wear=clamp(vColor.g*(.75+.6*mudN)+chip,0.,1.);
diffuseColor.rgb=mix(diffuse*vColor.r*(.8+.3*mudN)*mix(vec3(.72,.6,.46),vec3(1),grime),${vec3Of(THEME.bareSteel)}*dimK*(.95+.3*mudN)*vColor.r,wear);
float ml=1.05-.85*uMud,coat=max(smoothstep(ml,ml+.15,.4*mudN+.7*vColor.b+.6*corner)*smoothstep(.02,.12,vColor.b),smoothstep(.93,1.,vColor.b));
float dry=smoothstep(.5,.95,uMud)*(1.-.4*smoothstep(.85,1.,vColor.b))*smoothstep(.18,.42,lump);
diffuseColor.rgb=mix(diffuseColor.rgb,mix(${vec3Of(THEME.slurry, 0.7)}*(.75+.5*lump),${vec3Of(THEME.mud, 1.12)}*vec3(1.05,1.,.9)*(.78+.4*lump)*relief*(1.-.4*crack),dry)*dimK,coat);
float mudH=coat*(.05*lump+.04*uMud*mudN-.025*crack*dry);`;
}

const DAYLIGHT = `vec3 dayN=inverseTransformDirection(normal,viewMatrix);float dayUp=max(dayN.y,0.);
totalEmissiveRadiance+=uDay*${vec3Of(THEME.daylight)}*(diffuseColor.rgb*.6*dayUp*dayUp*dayUp+coat*(1.-dry)*.3*pow(dayUp,10.));`;
const POOLS = `float pool=pow(.5+.5*cos((vMudAt.z+7.4)*${POOL_K}),4.),inner=step(dot(vMudN.xy,vMudAt.xy),0.);
totalEmissiveRadiance+=${vec3Of(THEME.lampWarm)}*diffuseColor.rgb*(1.-coat)*(inner*(.25+1.6*pool)+.12);`;
const BUMP = `vec3 qx=dFdx(-vViewPosition),qy=dFdy(-vViewPosition),q1=cross(qy,normal),q2=cross(normal,qx);float qd=dot(qx,q1)*faceDirection;
normal=normalize(abs(qd)*normal-sign(qd)*(dFdx(mudH)*q1+dFdy(mudH)*q2));`;
const METAL = 'metalnessFactor=mix(mix(metalnessFactor,.45,wear),0.,coat);';
const CHURN = `vec2 cp=vec2(vMudAt.y+vMudAt.x*.6,vMudAt.z*2.2+vMudAt.x*.8)+vec2(uFlow,sin(vMudAt.y*.9+uFlow)*.6);
float churn=qn(cp*vec2(2.2,.6))*.6+qn(cp*vec2(6.,1.8)+4.)*.4,slurryTop=smoothstep(.8,.95,vMudN.y)*step(${CUT.floorY + 0.1},vMudAt.y);
float slurryCut=max(smoothstep(.8,.95,vMudN.x),smoothstep(.8,.95,vMudN.y)-slurryTop);
diffuseColor.rgb*=(.55+.95*churn*churn)*(1.+.6*slurryTop+.9*slurryCut);`;

function patched(source: string, patches: readonly Patch[]): string {
  return patches.reduce((text, [anchor, addition, swap]) => {
    if (!text.includes(anchor)) throw new Error(`shader anchor missing: ${anchor}`);
    return text.replace(anchor, swap ? addition : `${anchor}\n${addition}`);
  }, source);
}

function patch(
  material: MeshStandardMaterial,
  key: string,
  uniforms: MudUniforms,
  fragment: readonly Patch[],
): MeshStandardMaterial {
  return chainShaderPatch(material, key, (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = patched(shader.vertexShader, VERTEX);
    shader.fragmentShader = patched(shader.fragmentShader, [
      ['#include <common>', HEAD],
      ...fragment,
    ]);
  });
}

export function mudded(
  material: MeshStandardMaterial,
  uniforms: MudUniforms,
  baseHex: string,
  variant: MudVariant = 'plain',
): MeshStandardMaterial {
  const skin = variant === 'skin';
  return patch(material, `shield-mud-${baseHex}-${variant}`, uniforms, [
    ['#include <color_fragment>', colourChunk(baseHex, variant === 'head'), true],
    [
      '#include <roughnessmap_fragment>',
      'roughnessFactor=mix(mix(roughnessFactor,.3,wear),mix(.16,.95,dry),coat);',
    ],
    ['#include <metalnessmap_fragment>', skin ? `${METAL}metalnessFactor*=.7;` : METAL],
    ['#include <normal_fragment_maps>', BUMP],
    ['#include <emissivemap_fragment>', skin ? DAYLIGHT + POOLS : DAYLIGHT],
  ]);
}

export function churned(
  material: MeshStandardMaterial,
  uniforms: MudUniforms,
): MeshStandardMaterial {
  return patch(material, 'shield-churn', uniforms, [
    ['#include <color_fragment>', CHURN],
    [
      '#include <roughnessmap_fragment>',
      'roughnessFactor=mix(clamp(roughnessFactor+(.5-churn)*.3,.08,1.),.05,slurryTop);',
    ],
    [
      '#include <emissivemap_fragment>',
      `totalEmissiveRadiance+=${vec3Of(THEME.lampWarm)}*diffuseColor.rgb*(.7*slurryCut+.15*slurryTop);`,
    ],
  ]);
}
