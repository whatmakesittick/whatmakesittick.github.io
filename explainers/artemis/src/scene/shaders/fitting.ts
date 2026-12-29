import type { IUniform } from 'three';
import { FIRE, SCHEME_COLORS } from '../../theme';
import { OUTPUT_GLSL, f, toneOf } from './glsl';
import type { SkinLook } from './skin';

export interface FittingPlan {
  readonly gap: number;
  readonly firstRing: number;
  readonly secondRing: number;
  readonly lip: number;
  readonly halfHeight: number;
}

export const FROSTED: SkinLook = {
  key: 'frosted',
  uniforms: {},
  vertexHead: 'varying vec2 vCell;',
  vertex: 'vCell = uv;',
  head: 'varying vec2 vCell;\nuniform float uCold;',
  tone: /* glsl */ `
  {
    float away = length(vPlace.yz);
    vec4 wide = texture(uNoise, vPlace * 3.1);
    vec4 fine = texture(uNoise, vPlace * 14.);
    vec4 grains = texture(uNoise, vPlace * 43.);
    diffuseColor.rgb *= .86 + .2 * wide.r + .1 * (grains.g - .5);
    float rime = smoothstep(.56, .16, away + (wide.g - .5) * .42 + (fine.r - .5) * .2);
    rime *= .3 + .7 * smoothstep(.34, .58, fine.g + .34 * rime);
    rime *= vCell.x * uCold;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .92, .97) * (.88 + .24 * grains.r), rime * .92);
  }
  `,
  rough: 'roughnessFactor = mix(roughnessFactor, .92, .5 * vCell.x);',
  normal: /* glsl */ `
  {
    float lift = (texture(uNoise, vPlace * 14.).r * .008 + texture(uNoise, vPlace * 43.).g * .003) * vCell.x;
    normal = bumped(normal, -vViewPosition, vec3(dFdx(lift), dFdy(lift), 0.));
  }
  `,
  glow: 'totalEmissiveRadiance += diffuseColor.rgb * .05;',
};

export function flowLook(
  uniforms: Readonly<Record<'uTime' | 'uFlow', IUniform<number>>>,
): SkinLook {
  return {
    key: 'flow',
    uniforms: { ...uniforms },
    head: 'uniform float uTime;\nuniform float uFlow;',
    tone: /* glsl */ `
    {
      float across = vPlace.y / .1;
      float deep = sqrt(max(0., 1. - across * across));
      float run = vPlace.x + uTime * .42 * uFlow;
      vec4 streak = texture(uNoise, vec3(run * .9, vPlace.y * 5.2, .3));
      vec4 curl = texture(uNoise, vec3(run * 2.6 + streak.r * .4, vPlace.y * 11., .7));
      vec3 body = mix(vec3(.62, .87, .97), vec3(.14, .44, .68), deep * (.62 + .5 * streak.r));
      body += vec3(.5, .55, .6) * smoothstep(.62, .85, curl.g) * .28;
      body *= .82 + .3 * curl.r;
      diffuseColor.rgb = body;
    }
    `,
    glow: 'totalEmissiveRadiance += diffuseColor.rgb * .08;',
  };
}

export const CAVITY_VERTEX = /* glsl */ `
attribute float layer;
varying vec2 vAt;
varying float vLayer;
void main() {
  vAt = position.xy;
  vLayer = layer;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;

export function cavityFragment({
  gap,
  firstRing,
  secondRing,
  lip,
  halfHeight,
}: FittingPlan): string {
  return /* glsl */ `
  uniform highp sampler3D uNoise;
  uniform float uTime;
  uniform float uSecond;
  uniform float uLeak;
  uniform vec3 uSunTone;
  varying vec2 vAt;
  varying float vLayer;
  const vec3 BLUE = ${toneOf(SCHEME_COLORS.dark.hydrogen)};
  const vec3 GOLD = ${toneOf(FIRE.middle)};
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

  float strand(vec2 p, float seed, float side) {
    float up = side * p.y - ${f(firstRing)};
    if (up < 0.) return 0.;
    float reach = mix(1., .0, uSecond);
    float open_ = max(0., up - ${f(lip - firstRing)});
    float free = smoothstep(0., .05, open_);
    float t = uTime * .32;
    float sway = sin(p.y * 15. - t * 5.2 + seed * 7.) * .03 + sin(p.y * 43. - t * 9. + seed * 3.) * .008;
    float centre = ${f(gap)} + free * (sway * (1. + open_ * 5.) + (seed - .5) * .26 * smoothstep(0., .25, open_));
    float wide = .006 + free * (.006 + open_ * .06);
    float line = exp(-pow((p.x - centre) / wide, 2.));
    vec4 torn = texture(uNoise, vec3(p.x * 5. + seed, p.y * 1.6 - t * .55 * side, seed * .7));
    vec4 fine = texture(uNoise, vec3(p.x * 13., p.y * 5. - t * 1.1 * side, seed + .4));
    float body = line * smoothstep(.34, .62, torn.r * .7 + fine.g * .42);
    float fade = side > 0. ? exp(-open_ * 2.8) : exp(-open_ * 11.);
    float held = 1. - smoothstep(${f(secondRing - 0.045)}, ${f(secondRing - 0.03)}, abs(p.y));
    float pulse = .6 + .4 * sin(t * 6. + seed * 19.);
    return body * fade * pulse * mix(1., held * 1.6, uSecond) * mix(1., .75, reach);
  }

  void main() {
    float seed = hash(vec2(vLayer, 3.1));
    vec2 p = vAt;
    float gas = strand(p, seed, 1.) + strand(p, seed + .37, -1.) * .9;
    gas *= vLayer < .5 ? .62 : .4;
    float out_ = smoothstep(${f(lip)}, ${f(lip + 0.02)}, abs(p.y));
    vec4 mist = texture(uNoise, vec3(p * 3.2 - vec2(0., uTime * .09), seed));
    gas += .035 * (1. - uSecond) * out_ * step(0., p.y) * smoothstep(.45, .8, mist.r) * exp(-(p.y - ${f(lip)}) * 3.);
    vec3 light = mix(BLUE, vec3(.86, .95, 1.), .35) * gas * .62 * uLeak;
    vec2 size = vec2(.055, .075);
    float gold = 0.;
    for (int k = 0; k < 2; k++) {
      float speed = .13 + .06 * float(k);
      vec2 q = vec2(p.x + sin(p.y * 6. + vLayer * 2.) * .012, p.y - uTime * speed) + vec2(.31, .17) * float(k) + vLayer * .23;
      vec2 cell = floor(q / size);
      vec2 in_ = (fract(q / size) - .5) * size;
      float pick = hash(cell + vLayer * 17.);
      vec2 off = (vec2(hash(cell + 5.), hash(cell + 9.)) - .5) * size * .7;
      vec2 d = (in_ - off) / vec2(1., 2.3);
      gold += step(.6, pick) * (exp(-dot(d, d) / 3.2e-6) + .22 * exp(-dot(d, d) / 3.4e-5)) * (.5 + .5 * sin(uTime * 3. + pick * 40.));
    }
    float edge = smoothstep(${f(halfHeight)}, ${f(halfHeight - 0.1)}, abs(p.y));
    light += GOLD * gold * .6 * edge * out_;
    light *= mix(.55, 1.1, clamp(uSunTone.r * .25, 0., 1.)) ;
    gl_FragColor = vec4(light, 1.);
    ${OUTPUT_GLSL}
    gl_FragColor.a = clamp(gas * .32, 0., .7);
  }
  `;
}
