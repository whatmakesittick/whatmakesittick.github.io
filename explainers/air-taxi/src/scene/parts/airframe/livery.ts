import { Color, DoubleSide, FrontSide, MeshPhysicalMaterial } from 'three';
import type { Side } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import type { ShaderPatch } from '@core/scene/shaderPatch';

export const SKIN_KIND = { body: 0, wing: 1, tail: 2 } as const;

export type SkinKind = (typeof SKIN_KIND)[keyof typeof SKIN_KIND];

export interface SkyUniforms {
  readonly uSkyTop: { value: Color };
  readonly uSkyLow: { value: Color };
}

export interface Paints {
  readonly paint: string;
  readonly dark: string;
  readonly blue: string;
  readonly lining: string;
  readonly glass: string;
  readonly sky: SkyUniforms;
}

const PAINT = {
  roughness: 0.42,
  metalness: 0,
  clearcoat: 0.35,
  clearcoatRoughness: 0.2,
  envMapIntensity: 0.9,
};
const GLASS = { roughness: 0.08, metalness: 0, envMapIntensity: 0.55, transparent: true };
const GLASS_NEAR_OPACITY = 0.5;
const GLASS_FAR_OPACITY = 0.68;

export function skyUniforms(top: string, low: string): SkyUniforms {
  return { uSkyTop: { value: new Color(top) }, uSkyLow: { value: new Color(low) } };
}

export function setSky(sky: SkyUniforms, top: string, low: string): void {
  sky.uSkyTop.value.set(top);
  sky.uSkyLow.value.set(low);
}

const CHART_VERTEX = `#include <common>
attribute vec2 chart;
varying vec2 vChart;`;

const REGIONS = `varying vec2 vChart;
uniform float uKind;
uniform vec3 uDark,uBlue,uLining,uPaint,uSkyTop,uSkyLow;
float sMin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float sMax(float a,float b,float k){return -sMin(-a,-b,k);}
float edge(float d){float w=fwidth(d);return smoothstep(-w,w,d);}
float seam(float d){return 1.-.4*(1.-smoothstep(.005,.005+1.5*fwidth(d),abs(d)));}
float box(vec2 p,vec2 lo,vec2 hi,float r){vec2 q=max(lo-p,p-hi)+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float pillar(float a){return 1.6+.8*pow(a,1.5);}
float noseD(vec2 c){return pillar(abs(c.y))+.08-c.x;}
float bandD(vec2 c){float a=abs(c.y);float band=max((.22-a)*2.2,(a-.63+.04*smoothstep(1.2,-1.1,c.x))*2.2);
return max(sMax(c.x-pillar(a)+.08,band,.12),sMax(-1.15-c.x,band,.7));}
float glassD(vec2 c){float a=abs(c.y);vec2 p=vec2(c.x,a*2.2);
float screen=noseD(c)+.03;
float front=max(box(p,vec2(1.02,.6),vec2(3.,1.3),.1),c.x-pillar(a)+.15);
float side=min(box(p,vec2(.1,.6),vec2(.94,1.3),.1),box(p,vec2(-.92,.62),vec2(.02,1.26),.26));
return -min(screen,min(front,side));}
vec3 sky(vec3 n,float gain){vec3 v=normalize(vViewPosition);vec3 r=reflect(-v,n);
float up=dot(r,(viewMatrix*vec4(0,1,0,0)).xyz);
vec3 s=up>0.?mix(uSkyLow,uSkyTop,smoothstep(0.,.6,up)):uSkyLow*.15;
return s*(.04+.96*pow(1.-max(dot(n,v),0.),5.))*gain;}`;

const PAINT_FRAGMENT = `#include <color_fragment>
float darkMask=0.;
{vec2 c=vChart;vec3 k=diffuseColor.rgb/uPaint;vec3 col=diffuseColor.rgb;float a=abs(c.y);
if(uKind<.5){
if(glassD(c)>.006)discard;
darkMask=edge(-min(noseD(c),bandD(c)));
float door=max(max(c.x-pillar(a)+.08,-.55-c.x),(a-.84)*2.2);
col*=seam(door)*seam(door<0.?c.x-.98:1.)*seam(c.x+1.35)*seam(c.x+2.2);
float sweep=c.x+2.55-1.6*a;
col=mix(col,uBlue*k,max(edge(-sweep-.13),edge(.022-abs(sweep+.03))));
col=mix(col,uDark*k,darkMask);
if(!gl_FrontFacing){col=uLining*k;darkMask=0.;}
}else if(uKind<1.5){
float az=abs(c.y);
col*=seam(min(min(az-2.62,5.12-az),c.x-.74))*seam(min(min(az-.78,2.02-az),c.x-.74))*seam(c.x>.74?az-3.9:1.);
}else{
float az=abs(c.y);float root=az-.62-.4*c.x;
col=mix(col,uBlue*k,max(edge(-root),edge(.02-abs(root-.1))));
col*=seam(min(min(az-.32,2.02-az),c.x-.7));
}
diffuseColor.rgb=col;}`;

const ROUGHNESS_FRAGMENT = `#include <roughnessmap_fragment>
roughnessFactor=mix(roughnessFactor,.1,darkMask);`;

const BACK_FACE_FRAGMENT = `#include <lights_physical_fragment>
if(!gl_FrontFacing)material.clearcoat=0.;`;

const PAINT_SKY = `outgoingLight+=float(gl_FrontFacing)*sky(normal,mix(.14,.75,darkMask));
#include <opaque_fragment>`;

const GLASS_FRAGMENT = `#include <color_fragment>
float glassEdge=glassD(vChart);
if(glassEdge<-.01)discard;`;

const GLASS_OPACITY = `float clear=smoothstep(.012,.012+fwidth(glassEdge)*2.,glassEdge);
float facing=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
float far=mix(${GLASS_NEAR_OPACITY.toFixed(2)},${GLASS_FAR_OPACITY.toFixed(2)},smoothstep(3.,12.,length(vViewPosition)));
float tint=mix(far,mix(.8,.95,smoothstep(.4,.72,abs(vChart.y))),edge(-noseD(vChart)));
diffuseColor.a=edge(glassEdge)*mix(1.,mix(tint,1.,facing),clear);
outgoingLight=mix(uDark*.2,outgoingLight,clear)+sky(normal,.5)/max(diffuseColor.a,.3);
#include <opaque_fragment>`;

function uniformsOf(kind: SkinKind, paints: Paints) {
  return {
    ...paints.sky,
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

export function paintMaterial(kind: SkinKind, paints: Paints): MeshPhysicalMaterial {
  const side: Side = kind === SKIN_KIND.body ? DoubleSide : FrontSide;
  const material = new MeshPhysicalMaterial({
    ...PAINT,
    color: paints.paint,
    side,
    vertexColors: true,
  });
  return chainShaderPatch(
    material,
    'air-taxi-paint',
    regionPatch(kind, paints, [
      ['#include <color_fragment>', PAINT_FRAGMENT],
      ['#include <roughnessmap_fragment>', ROUGHNESS_FRAGMENT],
      ['#include <lights_physical_fragment>', BACK_FACE_FRAGMENT],
      ['#include <opaque_fragment>', PAINT_SKY],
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
