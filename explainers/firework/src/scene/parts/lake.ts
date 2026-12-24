import { CircleGeometry, Mesh, ShaderMaterial, Vector3 } from 'three';
import { registered } from '@core/scene/meshes';
import { WATER } from '../../model/geometry';
import type { Point } from '../../ids';
import type { PartContext } from './context';
import { SKY_TONE } from './night';
import type { NightLight } from './night';

const LAMPS = 3;

const VERTEX = `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = `
uniform vec3 uGlow, uBurst, uLamps[${LAMPS}];
uniform float uRadius, uTime;
varying vec3 vWorld;
${SKY_TONE}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float soft(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float wave(vec2 p) {
  return soft(p * .11 + uTime * .12) * 3.4 + soft(p * vec2(.42, .5) - uTime * .23) * 1.25 + soft(p * 1.6 + uTime * .4) * .34;
}
vec2 missOf(vec3 toward, vec3 look) {
  return vec2(length(cross(toward, look)), dot(toward, look));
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
  vec2 miss = missOf(uBurst - vWorld, back);
  float q = miss.x / uRadius;
  vec3 at = (uBurst - vWorld - back * miss.y) / uRadius;
  float lights = soft(at.xy * 7. + 11.) * soft(at.xy * 15. + 3.);
  float glint = (exp(-q * q * 1.3) * (.35 + 2.6 * lights) + .32 * exp(-q * 1.1)) * step(0., miss.y);
  float mirror = .05 + .95 * pow(1. - max(dot(-look, up), 0.), 4.);
  vec3 tone = skyTone(back) * (.3 + .62 * mirror);
  float bearing = atan(back.x, -back.z);
  float town = exp(-back.y * 46.) * exp(-bearing * bearing * 5.) * pow(soft(vec2(bearing * 70., 1.)), 3.);
  tone += vec3(.62, .34, .14) * town * mirror;
  tone += uGlow * glint * (.24 + .76 * mirror) * .8;
  for (int i = 0; i < ${LAMPS}; i++) {
    vec3 toward = uLamps[i] - vWorld;
    float off = missOf(toward, back).x / (.5 + length(toward) * .035);
    tone += vec3(1., .62, .26) * .6 * exp(-off * off) * mirror;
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
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { ...light, uLamps: { value: lamps.map((place) => new Vector3(...place)) } },
    }),
  );
  const lake = new Mesh(context.tracker.track(new CircleGeometry(WATER.radius, 72)), material);
  lake.rotation.x = -Math.PI / 2;
  lake.position.y = WATER.level;
  return lake;
}
