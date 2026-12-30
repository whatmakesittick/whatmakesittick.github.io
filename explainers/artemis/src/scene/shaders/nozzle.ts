import type { IUniform, Vector3 } from 'three';
import { FIRE, ROUTE } from '../../theme';
import { toneOf } from './glsl';
import { PAINT } from './skin';
import type { SkinLook } from './skin';

export interface NozzleUniforms {
  readonly uFire: IUniform<number>;
  readonly uChosen: IUniform<Vector3>;
}

export interface NozzlePlan {
  readonly bottom: number;
  readonly reach: number;
}

export function nozzleLook(uniforms: NozzleUniforms, plan: NozzlePlan): SkinLook {
  return {
    key: 'nozzle',
    tone: /* glsl */ `
    float lining = step(max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), .06);
    ${PAINT.tone}
    diffuseColor.rgb *= mix(1., .25, lining * smoothstep(0., 1.6, vPlace.y - uBottom));
    `,
    normal: 'if (lining > .5) { metalnessFactor = 0.; roughnessFactor = .9; }',
    rough: PAINT.rough,
    uniforms: { ...uniforms, uBottom: { value: plan.bottom }, uReach: { value: plan.reach } },
    head: 'uniform float uFire;\nuniform float uBottom;\nuniform float uReach;\nuniform vec3 uChosen;',
    glow: /* glsl */ `
    {
      float up = vPlace.y - uBottom;
      float throat = pow(smoothstep(.7, 2.9, up), 3.);
      float warmth = smoothstep(-.2, 1.8, up);
      vec3 burning = mix(vec3(.42, .30, .42), vec3(1., .52, .26), warmth) * (.03 + .3 * warmth * warmth);
      totalEmissiveRadiance += (burning + ${toneOf(FIRE.core)} * 3. * throat) * lining * uFire;
      float inside = uChosen.y * step(distance(vPlace.xz, uChosen.xz), uReach);
      float turned = 1. - abs(dot(normal, normalize(vViewPosition)));
      totalEmissiveRadiance += ${toneOf(ROUTE.real)} * inside * (.16 + 1.5 * turned * turned * turned);
      totalEmissiveRadiance += diffuseColor.rgb * inside * .5;
    }
    `,
  };
}
