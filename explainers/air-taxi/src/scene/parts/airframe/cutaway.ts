import { Color, DoubleSide, ShaderMaterial } from 'three';

const VERTEX = `varying vec3 vNormal;varying vec3 vView;
void main(){vec4 p=modelViewMatrix*vec4(position,1.);vView=-p.xyz;vNormal=normalMatrix*normal;gl_Position=projectionMatrix*p;}`;

const FRAGMENT = `uniform vec3 uTint,uRim;uniform float uBase,uGlow;
varying vec3 vNormal;varying vec3 vView;
void main(){float f=1.-abs(dot(normalize(vNormal),normalize(vView)));float r=pow(f,4.);
gl_FragColor=vec4(mix(uTint,uRim,r),uBase+uGlow*r);
#include <colorspace_fragment>
}`;

export interface CutawayLook {
  readonly tint: string;
  readonly rim: string;
  readonly base: number;
  readonly glow: number;
}

export function cutawayMaterial(look: CutawayLook): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uTint: { value: new Color(look.tint) },
      uRim: { value: new Color(look.rim) },
      uBase: { value: look.base },
      uGlow: { value: look.glow },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  });
}

export function setCutawayLook(material: ShaderMaterial, look: CutawayLook): void {
  material.uniforms.uTint.value.set(look.tint);
  material.uniforms.uRim.value.set(look.rim);
  material.uniforms.uBase.value = look.base;
  material.uniforms.uGlow.value = look.glow;
}
