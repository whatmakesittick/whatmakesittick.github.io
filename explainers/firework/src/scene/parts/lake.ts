import { CircleGeometry, Mesh, Vector3 } from 'three';
import { WATER } from '../../model/geometry';
import type { Point } from '../../ids';
import type { PartContext } from './context';
import { NOISE, WORLD_VERTEX } from './glsl';
import { shaded } from './material';
import { EACH_LIGHT, SKY_GLOW, SKY_TONE } from './night';
import type { NightLight } from './night';
import { PICTURE_SPOT, createPicture } from './picture';
import type { PictureFrame } from './picture';

const LAMPS = 3;
const PICTURE_SIZE = 256;
const LEAST_GLINT_M = 36;

const MIRRORED = `
const float glintShare = 1.1;
uniform vec3 uMiddle;
${PICTURE_SPOT}
vec3 starsIn(vec3 look, vec3 up, float away) {
  vec3 seen = vec3(0.);
  vec3 lean = normalize(vec3(look.x, 0., look.z));
  float spread = .014 + .06 * smoothstep(150., 900., away);
  for (int i = -3; i <= 3; i++) {
    float tilt = float(i) / 3.;
    vec3 back = reflect(look, normalize(up - lean * tilt * spread));
    float ahead = dot(uMiddle - vWorld, back);
    vec3 at = spotOf(vWorld + back * max(ahead, 1.));
    seen += textureLod(uPicture, at.xy, .8).rgb * at.z * step(0., back.y) * exp(-tilt * tilt * 1.4);
  }
  return seen / 3.4;
}
`;

const UNMIRRORED = `
const float glintShare = 1.;
vec3 starsIn(vec3 look, vec3 up, float away) { return vec3(0.); }
`;

const waterFragment = (mirror: string) => `
uniform vec3 uLamps[${LAMPS}];
varying vec3 vWorld;
${SKY_TONE}
${SKY_GLOW}
${NOISE}
${mirror}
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
  vec3 tone = (skyTone(back) + skyGlow(back, vWorld, 0.) * 1.3) * (.3 + .62 * mirror);
  float bearing = atan(look.x + up.x * .2, -look.z);
  float calmer = smoothstep(.3, .7, cloud(vec2(bearing * 15., log(away) * 17. - uTime * .2)));
  float town = pow(soft(vec2(bearing * 31., 1.)), 5.) * exp(-bearing * bearing * 5. + look.y * 7.);
  tone += vec3(.95, .54, .23) * town * (.25 + .75 * calmer);
  float level = smoothstep(-.92, -.45, look.y);
  vec3 lit = vec3(0.);
  ${EACH_LIGHT}
    vec3 toward = uBurst[i] - vWorld, over = uBurst[i] - cameraPosition;
    float ahead = dot(toward, back);
    float wide = max(uRadius[i], ${LEAST_GLINT_M}.);
    vec3 at = (toward - back * ahead) / wide;
    float q = length(at * vec3(1., .42, 1.));
    float glint = (exp(-q * q * 1.3) + .32 * exp(-q * 1.1)) * smoothstep(-wide, wide * 1.6, ahead);
    float side = (bearing - atan(over.x, -over.z)) * length(over.xz) / wide;
    float path = exp(-side * side * .8 + look.y * 2.5) * (.12 + .5 * calmer) * step(0., -over.z) * level;
    lit += uGlow[i] * (glint * glintShare * (.3 + .7 * mirror) + path * .85) * min(1.1, 90. / wide);
  }
  float bands = smoothstep(.34, .66, cloud(vec2(bearing * 9. + uTime * .05, log(away) * 34. - uTime * .3)));
  float broken = mix(1.1, .7 + .8 * bands, level);
  tone += (lit + starsIn(look, up, away) * (.55 + .45 * mirror)) * broken;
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

export function buildLake(
  context: PartContext,
  light: NightLight,
  lamps: readonly Point[],
  burst: PictureFrame | null,
): Mesh {
  const uLamps = { value: lamps.map((place) => new Vector3(...place)) };
  const picture = burst && createPicture(context, burst, PICTURE_SIZE);
  const fragment = waterFragment(picture ? MIRRORED : UNMIRRORED);
  const water = shaded(context, 'backdrop', [WORLD_VERTEX, fragment], {
    ...light,
    ...picture?.uniforms,
    ...(burst && { uMiddle: burst.uMiddle }),
    uLamps,
  });
  const lake = new Mesh(context.tracker.track(new CircleGeometry(WATER.radius, 72)), water);
  lake.rotation.x = -Math.PI / 2;
  lake.position.y = WATER.level;
  const eye = new Vector3();
  lake.onBeforeRender = (renderer, _, camera) => {
    eye.copy(camera.position).y = 2 * WATER.level - camera.position.y;
    picture?.take(renderer, eye);
  };
  return lake;
}
