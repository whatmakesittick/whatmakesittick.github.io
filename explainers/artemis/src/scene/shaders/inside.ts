import type { IUniform, Vector4 } from 'three';
import { FIRE } from '../../theme';
import { toneOf } from './glsl';
import type { SkinLook } from './skin';

export const INSIDE: SkinLook = {
  key: 'inside',
  vertexHead: 'varying vec2 vCell;',
  vertex: 'vCell = uv;',
  head: 'varying vec2 vCell;',
  tone: /* glsl */ `
  {
    vec2 wide = fwidth(vCell);
    vec2 edge = abs(fract(vCell) - .5);
    vec2 line = smoothstep(vec2(.5) - .06 - wide, vec2(.5) - .02, edge);
    float grid = max(line.x, line.y) * smoothstep(.5, .12, max(wide.x, wide.y));
    diffuseColor.rgb *= 1. - .34 * grid;
    diffuseColor.rgb *= .92 + .16 * texture(uNoise, vPlace * vec3(.17, .06, .17)).r;
  }
  `,
  glow: 'totalEmissiveRadiance += diffuseColor.rgb * .07;',
};

export const LIVED_IN: SkinLook = {
  ...INSIDE,
  key: 'lived-in',
  glow: 'totalEmissiveRadiance += diffuseColor.rgb * vec3(.34, .31, .26);',
};

export interface LiquidUniforms {
  readonly uTank: IUniform<Vector4>;
  readonly uLevel: IUniform<number>;
  readonly uReach: IUniform<number>;
}

export interface LiquidTones {
  readonly key: string;
  readonly shallow: string;
  readonly deep: string;
  readonly clear: number;
}

export function liquidLook(tones: LiquidTones, uniforms: LiquidUniforms): SkinLook {
  return {
    key: `liquid-${tones.key}`,
    uniforms: { ...uniforms },
    vertexHead: /* glsl */ `
    uniform vec4 uTank;
    uniform float uLevel;
    uniform float uReach;
    varying vec3 vFrom;
    varying float vFlat;
    `,
    vertex: /* glsl */ `
    {
      float share = length(position.xz) / uTank.x;
      float bulge = 1. - sqrt(max(0., 1. - share * share));
      float low = uTank.y + uTank.w * bulge;
      float high = uTank.z - uTank.w * bulge;
      vFlat = step(1.5, uv.x);
      if (uv.x < .5) transformed.y = min(low, uLevel);
      else if (uv.x < 1.5) transformed.y = clamp(uLevel, low, high);
      else transformed = vec3(position.x * uReach, uLevel, position.z * uReach);
      vFrom = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
    }
    `,
    head: /* glsl */ `
    uniform vec4 uTank;
    uniform float uLevel;
    varying vec3 vFrom;
    varying float vFlat;
    `,
    tone: /* glsl */ `
    vec3 through = normalize(vPlace - vFrom);
    float liquidDepth;
    {
      float a = max(dot(through.xz, through.xz), 1e-4);
      float b = dot(vPlace.xz, through.xz);
      float c = dot(vPlace.xz, vPlace.xz) - uTank.x * uTank.x;
      float toWall = (-b + sqrt(max(b * b - a * c, 0.))) / a;
      float toEnd = through.y < 0. ? (uTank.y - vPlace.y) / through.y : (uLevel - vPlace.y) / max(through.y, 1e-3);
      liquidDepth = max(0., min(toWall, vFlat > .5 && through.y > 0. ? toWall : max(toEnd, 0.)));
      vec3 far = vPlace + through * liquidDepth;
      vec4 swirl = texture(uNoise, vec3(far.x, vPlace.y * .4, far.z) * .16);
      float seen = exp(-liquidDepth * ${tones.clear.toFixed(3)});
      vec2 cell = vec2(atan(far.x, far.z) * uTank.x, far.y) / .55;
      vec2 line = smoothstep(.36, .5, abs(fract(cell) - .5)) * smoothstep(.45, .1, fwidth(vPlace.y) * 2.);
      float grid = max(line.x, line.y) * step(liquidDepth + .001, vFlat > .5 && through.y > 0. ? 1e4 : toWall + .002) * step(toWall, liquidDepth + .001);
      vec3 body = mix(${toneOf(tones.shallow)}, ${toneOf(tones.deep)}, 1. - seen);
      body *= .84 + .32 * swirl.r;
      body *= 1. - .42 * grid * seen;
      float under = uLevel - vPlace.y;
      float height = clamp((vPlace.y - uTank.y) / (uTank.z - uTank.y), 0., 1.);
      body *= mix(.62, 1.06, height);
      body = mix(body, vec3(1.), (1. - vFlat) * (.5 * exp(-under * under * 90.) + .14 * exp(-under * .9)));
      diffuseColor.rgb = body;
    }
    `,
    normal: /* glsl */ `
    if (vFlat > .5) {
      float swell = texture(uNoise, vec3(vPlace.xz * .11, .2)).r * .5 + texture(uNoise, vec3(vPlace.xz * .37, .6)).g * .12;
      normal = bumped(normal, -vViewPosition, vec3(dFdx(swell), dFdy(swell), 0.));
    } else {
      normal = normalize(mix(normal, normalize(vViewPosition), .72));
    }
    `,
    glow: 'totalEmissiveRadiance += diffuseColor.rgb * mix(.16, .06, vFlat);',
  };
}

export interface GrainUniforms {
  readonly uHollow: IUniform<number>;
  readonly uStar: IUniform<number>;
  readonly uBurn: IUniform<number>;
  readonly uTime: IUniform<number>;
}

export interface GrainShape {
  readonly casing: number;
  readonly points: number;
  readonly reach: number;
  readonly star: readonly [bottom: number, top: number];
  readonly joints: readonly number[];
}

export function grainLook(shape: GrainShape, uniforms: GrainUniforms): SkinLook {
  const { casing, points, reach, star, joints } = shape;
  const gaps = joints.map((at) => `abs(vPlace.y - ${at.toFixed(1)})`);
  const gap = gaps.reduce((least, next) => `min(${least}, ${next})`);
  return {
    key: 'grain',
    uniforms: { ...uniforms },
    vertexHead: /* glsl */ `
    uniform float uHollow;
    uniform float uStar;
    varying float vInto;
    varying float vWall;
    varying float vPoint;
    `,
    vertex: /* glsl */ `
    {
      float turn = atan(position.x, position.z);
      float inStar = step(${star[0].toFixed(1)}, uv.y);
      float point = pow(.5 + .5 * cos(${points.toFixed(1)} * turn + 1.2), 1.6);
      float inner = uHollow + inStar * uStar * ${reach.toFixed(2)} * point;
      inner = min(inner, ${casing.toFixed(2)});
      float away = mix(inner, ${casing.toFixed(2)}, uv.x);
      transformed = vec3(sin(turn) * away, position.y, cos(turn) * away);
      vInto = away - inner;
      vWall = step(.5, abs(dot(normalize(position.xz), normal.xz)));
      vPoint = inStar * uStar * point;
    }
    `,
    head: /* glsl */ `
    uniform float uBurn;
    uniform float uTime;
    varying float vInto;
    varying float vWall;
    varying float vPoint;
    `,
    tone: /* glsl */ `
    float grainWall = smoothstep(.999, 1., vWall);
    {
      vec4 mixed_ = texture(uNoise, vPlace * .5);
      vec4 fine = texture(uNoise, vPlace * 2.1);
      diffuseColor.rgb *= .8 + .22 * mixed_.r + .24 * (fine.a - .4);
      float joint = ${gap};
      diffuseColor.rgb *= mix(mix(.3, 1., grainWall), 1., smoothstep(.03, .09, joint));
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.35, .27, .22), grainWall * .7);
    }
    `,
    glow: /* glsl */ `
    totalEmissiveRadiance += diffuseColor.rgb * .08;
    if (uBurn > 0.) {
      vec4 lick = texture(uNoise, vec3(vPlace.x * .42, vPlace.y * .1 + uTime * 1.3, vPlace.z * .42));
      vec4 quick = texture(uNoise, vec3(vPlace.x * 1.1, vPlace.y * .24 + uTime * 2.3, vPlace.z * 1.1) + .4);
      float heat = .62 + .9 * (lick.r - .5) + .5 * (quick.g - .5) - .3 * vPoint;
      vec3 fire = mix(${toneOf(FIRE.edge)}, ${toneOf(FIRE.middle)}, smoothstep(.2, .6, heat));
      fire = mix(fire, ${toneOf(FIRE.core)}, smoothstep(.5, 1., heat));
      float edge = exp(-vInto * 9.) * .8 + exp(-vInto * 2.4) * .16;
      totalEmissiveRadiance += fire * mix(edge, 1.7 * (.5 + heat) * (1. - .8 * vPoint * vPoint), grainWall) * uBurn;
    }
    `,
  };
}
