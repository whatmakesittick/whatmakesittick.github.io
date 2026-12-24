import { CircleGeometry, Mesh, Vector3 } from 'three';
import { WATER } from '../../model/geometry';
import type { Point } from '../../ids';
import type { PartContext } from './context';
import { NOISE, WORLD_VERTEX } from './glsl';
import { shaded } from './material';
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
  back.y = abs(back.y) + .05;
  float mirror = .05 + .95 * pow(1. - max(dot(-look, up), 0.), 4.);
  vec3 tone = skyTone(back) * (.3 + .62 * mirror);
  float bearing = atan(look.x + up.x * .2, -look.z);
  float calmer = smoothstep(.25, .75, soft(vec2(bearing * 24., log(away) * 26. - uTime * .3)));
  float town = pow(soft(vec2(bearing * 31., 1.)), 5.) * exp(-bearing * bearing * 5. + look.y * 7.);
  tone += vec3(.95, .54, .23) * town * (.25 + .75 * calmer);
  vec3 toward = uBurst - vWorld, over = uBurst - cameraPosition;
  float ahead = dot(toward, back);
  vec3 at = (toward - back * ahead) / uRadius;
  float q = length(at * vec3(1., .42, 1.));
  float lights = soft(at.xy * 7. + 11.) * soft(at.xy * 15. + 3.);
  float glint = (exp(-q * q * 1.3) * (.35 + 2.6 * lights) + .32 * exp(-q * 1.1)) * step(0., ahead);
  float side = (bearing - atan(over.x, -over.z)) * length(over.xz) / uRadius;
  float path = exp(-side * side * 1.3) * (.12 + .5 * calmer) * step(0., -over.z);
  tone += uGlow * (glint * (.3 + .7 * mirror) * 1.3 + path * .5);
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
  const uLamps = { value: lamps.map((place) => new Vector3(...place)) };
  const water = shaded(context, 'backdrop', [WORLD_VERTEX, FRAGMENT], { ...light, uLamps });
  const lake = new Mesh(context.tracker.track(new CircleGeometry(WATER.radius, 72)), water);
  lake.rotation.x = -Math.PI / 2;
  lake.position.y = WATER.level;
  return lake;
}
