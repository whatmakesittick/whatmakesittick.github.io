import { CircleGeometry, Mesh, ShaderMaterial, Vector3 } from 'three';
import { registered } from '@core/scene/meshes';
import { WATER } from '../../model/geometry';
import type { Point } from '../../ids';
import type { PartContext } from './context';
import { NOISE, WORLD_VERTEX } from './glsl';
import { SKY_TONE } from './night';
import type { NightLight } from './night';

const LAMPS = 3;

const FRAGMENT = `
uniform vec3 uGlow, uBurst, uLamps[${LAMPS}];
uniform float uRadius, uTime;
varying vec3 vWorld;
${SKY_TONE}
${NOISE}
float wave(vec2 p) {
  return soft(p * .11 + uTime * .12) * 3.4 + soft(p * vec2(.42, .5) - uTime * .23) * 1.25 + soft(p * 1.6 + uTime * .4) * .34 + soft(p * vec2(3.7, 4.9) - uTime * .7) * .13;
}
void main() {
  vec3 look = vWorld - cameraPosition;
  float away = length(look);
  look /= away;
  float span = max(.22, away * .0032);
  float here = wave(vWorld.xz);
  vec2 slope = vec2(wave(vWorld.xz + vec2(span, 0.)) - here, wave(vWorld.xz + vec2(0., span)) - here) / span;
  float calm = 1. / (1. + away * .0009);
  vec3 up = normalize(vec3(-slope.x * .2 * calm, 1., -slope.y * .3 * calm));
  vec3 back = reflect(look, up);
  back.y = abs(back.y);
  vec3 toward = uBurst - vWorld;
  float ahead = dot(toward, back);
  vec3 at = (toward - back * ahead) / uRadius;
  float q = length(at * vec3(1., .42, 1.));
  float lights = soft(at.xy * 7. + 11.) * soft(at.xy * 15. + 3.);
  float glint = (exp(-q * q * 1.3) * (.35 + 2.6 * lights) + .32 * exp(-q * 1.1)) * step(0., ahead);
  float mirror = .05 + .95 * pow(1. - max(dot(-look, up), 0.), 4.);
  vec3 tone = skyTone(back) * (.3 + .62 * mirror);
  float bearing = atan(back.x, -back.z);
  float town = exp(-back.y * 46.) * exp(-bearing * bearing * 5.) * pow(soft(vec2(bearing * 70., 1.)), 3.);
  tone += vec3(.62, .34, .14) * town * mirror;
  tone += uGlow * glint * (.3 + .7 * mirror) * 1.15;
  for (int i = 0; i < ${LAMPS}; i++) {
    vec3 lamp = uLamps[i] - vWorld;
    float off = length(cross(lamp, back)) / (.35 + length(lamp) * .016);
    tone += vec3(1., .62, .26) * .7 * exp(-off * off) * mirror;
  }
  float haze = smoothstep(500., ${WATER.radius}., away);
  tone = mix(tone, vec3(.05, .047, .062), haze * .45);
  gl_FragColor = vec4(tone + (hash(gl_FragCoord.xy) - .5) * .008, 1.);
}
`;

export function buildLake(context: PartContext, light: NightLight, lamps: readonly Point[]): Mesh {
  const material = registered(
    context,
    'backdrop',
    new ShaderMaterial({
      vertexShader: WORLD_VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { ...light, uLamps: { value: lamps.map((place) => new Vector3(...place)) } },
    }),
  );
  const lake = new Mesh(context.tracker.track(new CircleGeometry(WATER.radius, 72)), material);
  lake.rotation.x = -Math.PI / 2;
  lake.position.y = WATER.level;
  return lake;
}
