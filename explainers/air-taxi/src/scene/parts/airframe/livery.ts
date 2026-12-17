import { Color, DoubleSide, FrontSide, MeshPhysicalMaterial } from 'three';
import type { Side } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import type { ShaderPatch } from '@core/scene/shaderPatch';

export const SKIN_KIND = { body: 0, wing: 1, tail: 2 } as const;

export type SkinKind = (typeof SKIN_KIND)[keyof typeof SKIN_KIND];

export interface Paints {
  readonly paint: string;
  readonly dark: string;
  readonly blue: string;
  readonly lining: string;
  readonly glass: string;
}

const PAINT = { roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.1 };
const GLASS = { roughness: 0.03, metalness: 0, envMapIntensity: 1.6, transparent: true };
const GLASS_NEAR_OPACITY = 0.5;
const GLASS_FAR_OPACITY = 0.95;

const CHART_VERTEX = `#include <common>
attribute vec2 chart;
varying vec2 vChart;`;

const REGIONS = `varying vec2 vChart;
uniform float uKind;
uniform vec3 uDark,uBlue,uLining,uPaint;
float sMin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float edge(float d){float w=fwidth(d);return smoothstep(-w,w,d);}
float seam(float d){return 1.-.55*(1.-smoothstep(.0025,.0025+1.5*fwidth(d),abs(d)));}
float capX(float a){return .8+smoothstep(.0,.42,a)+.4*a;}
float capD(vec2 c){float a=abs(c.y);float g=(capX(a+.01)-capX(a-.01))*22.7;return (c.x-capX(a))/sqrt(1.+g*g);}
float sBot(float x){return .82-.2*smoothstep(1.5,-.55,x);}
float winD(vec2 c){float a=abs(c.y);float f=-capD(c)-.085;float t=(a-.25-.1*smoothstep(1.,-.55,c.x))*2.2;
return sMin(sMin(f,t,.1),sMin(c.x+.5,(sBot(c.x)-a)*2.2,.6),.3);}
float glassD(vec2 c){float a=abs(c.y);
float s=sMin(sMin(capD(c),2.6-c.x,.12),(.6-.3*smoothstep(2.05,2.6,c.x)-a)*2.2,.16);
return max(s,min(winD(c),abs(c.x-.9)-.04))-.03;}`;

const PAINT_FRAGMENT = `#include <color_fragment>
float darkMask=0.;
{vec2 c=vChart;vec3 k=diffuseColor.rgb/uPaint;vec3 col=diffuseColor.rgb;
if(uKind<.5){
if(glassD(c)>.006)discard;
float a=abs(c.y);
darkMask=edge(max(capD(c),winD(c)));
float door=min(min(-capD(c)-.085,c.x+.3),min((.9-a)*2.2,(a-.15)*2.2));
float m=seam(door)*seam(door>0.?c.x-.9:1.)*seam(c.x+.62);
float hatch=min(min(c.x+1.6,-1.1-c.x),min((a-.42)*2.2,(.62-a)*2.2));
m*=seam(hatch);
col=mix(col,uBlue*k*.82,edge(-2.3-1.15*a-c.x));
col=mix(col*m,uDark*k,darkMask);
if(!gl_FrontFacing){col=uLining*k;darkMask=0.;}
}else{
float az=abs(c.y);
float m=uKind<1.5
?seam(min(min(az-2.62,5.12-az),c.x-.74))*seam(min(min(az-.78,2.02-az),c.x-.74))*seam(c.x>.74?az-3.9:1.)
:seam(min(min(az-.32,2.02-az),c.x-.7));
col*=m;
}
diffuseColor.rgb=col;}`;

const ROUGHNESS_FRAGMENT = `#include <roughnessmap_fragment>
roughnessFactor=mix(roughnessFactor,.12,darkMask);`;

const BACK_FACE_FRAGMENT = `#include <lights_physical_fragment>
if(!gl_FrontFacing)material.clearcoat=0.;`;

const GLASS_FRAGMENT = `#include <color_fragment>
float glassEdge=glassD(vChart);
if(glassEdge<-.01)discard;`;

const GLASS_OPACITY = `float clear=smoothstep(.012,.012+fwidth(glassEdge)*2.,glassEdge);
float facing=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
float far=mix(${GLASS_NEAR_OPACITY.toFixed(2)},${GLASS_FAR_OPACITY.toFixed(2)},smoothstep(3.,12.,length(vViewPosition)));
outgoingLight=mix(uDark*.2,outgoingLight,clear);
diffuseColor.a=edge(glassEdge)*mix(1.,mix(far,1.,facing),clear);
#include <opaque_fragment>`;

function uniformsOf(kind: SkinKind, paints: Paints) {
  return {
    uKind: { value: kind },
    uDark: { value: new Color(paints.dark) },
    uBlue: { value: new Color(paints.blue) },
    uLining: { value: new Color(paints.lining) },
    uPaint: { value: new Color(paints.paint) },
  };
}

function regionPatch(
  kind: SkinKind,
  paints: Paints,
  fragment: readonly [string, string][],
): ShaderPatch {
  const uniforms = uniformsOf(kind, paints);
  return (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', CHART_VERTEX)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvChart=chart;');
    shader.fragmentShader = fragment.reduce(
      (source, [chunk, code]) => source.replace(chunk, code),
      shader.fragmentShader.replace('#include <common>', `#include <common>\n${REGIONS}`),
    );
  };
}

export function paintMaterial(kind: SkinKind, color: string, paints: Paints): MeshPhysicalMaterial {
  const side: Side = kind === SKIN_KIND.body ? DoubleSide : FrontSide;
  const material = new MeshPhysicalMaterial({ ...PAINT, color, side, vertexColors: true });
  return chainShaderPatch(
    material,
    'air-taxi-paint',
    regionPatch(kind, paints, [
      ['#include <color_fragment>', PAINT_FRAGMENT],
      ['#include <roughnessmap_fragment>', ROUGHNESS_FRAGMENT],
      ['#include <lights_physical_fragment>', BACK_FACE_FRAGMENT],
    ]),
  );
}

export function glassMaterial(paints: Paints): MeshPhysicalMaterial {
  const material = new MeshPhysicalMaterial({ ...GLASS, color: paints.glass, depthWrite: false });
  return chainShaderPatch(
    material,
    'air-taxi-glass',
    regionPatch(SKIN_KIND.body, paints, [
      ['#include <color_fragment>', GLASS_FRAGMENT],
      ['#include <opaque_fragment>', GLASS_OPACITY],
    ]),
  );
}
