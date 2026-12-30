import type { ShaderPatch } from '@core/scene/shaderPatch';
import type { Uniforms } from '../parts/context';

const VERTEX_HEAD = /* glsl */ `
varying vec3 vPlace;
varying vec3 vWorldAt;
#include <common>
`;

const VERTEX_BODY = /* glsl */ `
#include <project_vertex>
vPlace = transformed;
#ifdef USE_INSTANCING
  vWorldAt = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;
#else
  vWorldAt = (modelMatrix * vec4(transformed, 1.)).xyz;
#endif
`;

const FRAGMENT_HEAD = /* glsl */ `
#include <common>
varying vec3 vPlace;
varying vec3 vWorldAt;
uniform highp sampler3D uNoise;
uniform vec3 uUp;
uniform vec3 uSkyLow;
uniform vec3 uSkyHigh;
uniform vec3 uSkyGlow;
uniform vec3 uGroundTone;
uniform vec3 uGlowWay;
uniform vec3 uShade;
uniform vec3 uRim;
uniform vec3 uSun;
uniform float uFade;
uniform float uStars;
float fadeAt(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec3 aroundAt(vec3 way, float blur) {
  float rise = dot(way, uUp);
  float sunny = .5 + .5 * dot(way, uGlowWay);
  vec3 low = mix(uSkyLow, uSkyGlow, sunny * sunny);
  vec3 sky = mix(low, uSkyHigh, 1. - exp(-max(rise, 0.) * 3.));
  return uShade * mix(uGroundTone, sky, smoothstep(-.05 - blur, .05 + blur, rise));
}
vec3 bumped(vec3 n, vec3 at, vec3 slope) {
  vec3 dx = dFdx(at);
  vec3 dy = dFdy(at);
  vec3 a = cross(dy, n);
  vec3 b = cross(n, dx);
  float whole = dot(dx, a);
  vec2 push = slope.xy * sign(whole);
  return normalize(abs(whole) * n - (push.x * a + push.y * b));
}
`;

const AMBIENT = /* glsl */ `
#include <lights_fragment_maps>
{
  vec3 outward = inverseTransformDirection(geometryNormal, viewMatrix);
  vec3 mirror = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
  iblIrradiance += aroundAt(outward, .95) * PI * uFill;
  radiance += aroundAt(mirror, material.roughness) * uFill;
  float turned = 1. - clamp(dot(geometryNormal, geometryViewDir), 0., 1.);
  vec3 rimWay = normalize(uSun + uUp * .35);
  float towards = smoothstep(-.35, .75, dot(outward, rimWay));
  iblIrradiance += uRim * PI * (turned * turned * turned * 1.6 + .1) * towards;
}
`;

const LEAVING = /* glsl */ `
outgoingLight *= mix(1., smoothstep(0., .5, uFade), uStars);
#include <opaque_fragment>
`;

export interface SkinLook {
  readonly key: string;
  readonly vertexHead?: string;
  readonly vertex?: string;
  readonly head?: string;
  readonly tone?: string;
  readonly normal?: string;
  readonly rough?: string;
  readonly glow?: string;
  readonly uniforms?: Uniforms;
}

export function skinPatch(look: SkinLook, uniforms: Uniforms): ShaderPatch {
  return (shader) => {
    Object.assign(shader.uniforms, uniforms, look.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `${look.vertexHead ?? ''}\n${VERTEX_HEAD}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${look.vertex ?? ''}`)
      .replace('#include <project_vertex>', VERTEX_BODY);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `uniform float uFill;\n${FRAGMENT_HEAD}\n${look.head ?? ''}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        if (uFade < .999 && fadeAt(gl_FragCoord.xy) > uFade) discard;
        ${look.tone ?? ''}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>\n${look.rough ?? ''}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>\n${look.normal ?? ''}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n${look.glow ?? ''}`,
      )
      .replace('#include <lights_fragment_maps>', AMBIENT)
      .replace('#include <opaque_fragment>', LEAVING);
  };
}

const RELIEF = /* glsl */ `
float reliefPixel = length(fwidth(vPlace));
`;

export const FOAM: SkinLook = {
  key: 'foam',
  tone: /* glsl */ `
  float footprint = length(fwidth(vPlace));
  vec4 foamWide = texture(uNoise, vPlace * vec3(.071, .023, .071));
  vec4 foamRuns = texture(uNoise, vPlace * vec3(.31, .034, .31) + .3);
  vec4 foamGrain = texture(uNoise, vPlace * .62);
  float mottled = (foamWide.r - .5) * .34 + (foamRuns.g - .5) * .3 + (foamGrain.r - .5) * .3 + (foamGrain.a - .5) * .16;
  diffuseColor.rgb *= 1. + mottled;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.14, 1.02, .78), clamp((foamRuns.b - .45) * 1.4, 0., .55));
  `,
  normal: /* glsl */ `
  ${RELIEF}
  {
    float lift = texture(uNoise, vPlace * .62).r * .05 + texture(uNoise, vPlace * 1.9).a * .022 + texture(uNoise, vPlace * vec3(.2, .05, .2)).g * .05;
    normal = bumped(normal, -vViewPosition, vec3(dFdx(lift), dFdy(lift), 0.) * smoothstep(.5, .02, reliefPixel));
  }
  `,
};

export const PAINT: SkinLook = {
  key: 'paint',
  tone: /* glsl */ `
  vec4 grime = texture(uNoise, vPlace * vec3(.21, .035, .21) + .7);
  vec4 speck = texture(uNoise, vPlace * .9);
  diffuseColor.rgb *= .93 + .1 * grime.r + .06 * (speck.g - .5);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.93, .88, .8), clamp((grime.b - .52) * 1.7, 0., .4));
  `,
  rough: /* glsl */ `
  roughnessFactor *= .88 + .3 * texture(uNoise, vPlace * vec3(.4, .1, .4)).r;
  `,
};

export const PLAIN: SkinLook = { key: 'plain' };

export const STEEL: SkinLook = {
  key: 'steel',
  tone: /* glsl */ `
  vec4 worn = texture(uNoise, vPlace * vec3(.09, .03, .09));
  diffuseColor.rgb *= .8 + .4 * worn.r;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.3, .25, .2), clamp((worn.b - .62) * 1.2, 0., .16));
  `,
};

export interface Burn {
  readonly uChar: { value: number };
  readonly uEmber: { value: number };
  readonly uTime: { value: number };
}

export function burntLook(base: SkinLook, burn: Burn, bottom: number): SkinLook {
  const low = bottom.toFixed(2);
  return {
    key: `burnt-${base.key}-${low}`,
    rough: base.rough,
    uniforms: { ...burn },
    head: `uniform float uChar;\nuniform float uEmber;\nuniform float uTime;`,
    tone: /* glsl */ `
    ${base.tone ?? ''}
    {
      float up = vPlace.y - ${low};
      float around = atan(vPlace.z, vPlace.x);
      vec4 runs = texture(uNoise, vec3(cos(around) * .9, up * .09, sin(around) * .9));
      vec4 spots = texture(uNoise, vPlace * .55);
      float soot = max(smoothstep(3.6, -.2, up + (runs.r - .5) * 5. + (spots.g - .5) * 1.4), .42 + .5 * smoothstep(2.7, 3.1, up) + .3 * (spots.r - .5));
      vec3 toasted = mix(vec3(.25, .155, .09), vec3(.045, .036, .032), smoothstep(.35, .85, soot));
      diffuseColor.rgb = mix(diffuseColor.rgb, toasted * (.7 + .6 * spots.r), uChar * clamp(soot * 1.35, 0., .96));
    }
    `,
    glow: /* glsl */ `
    {
      float up = vPlace.y - ${low};
      float hot = smoothstep(.42, -.05, up);
      float graze = pow(1. - abs(dot(normal, normalize(vViewPosition))), 1.6);
      float licks = texture(uNoise, vec3(vPlace.x * .5, up * .16 - uTime * 1.7, vPlace.z * .5)).r;
      float wash = exp(-up * .95) * (.25 + 1.5 * graze) * (.35 + 1.3 * smoothstep(.35, .7, licks));
      totalEmissiveRadiance += (vec3(1., .40, .11) * hot * hot * 3.4 + vec3(1., .36, .06) * wash * .5) * uEmber;
    }
    `,
  };
}
