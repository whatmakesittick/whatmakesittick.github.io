import { FIELD } from '../../../theme';
import { FLOW } from '../flow';
import { BESIDE_THE_EARTH, STRETCHED, f, tone } from './glsl';

export const WIND_RANGE_RE = { from: -36, long: 104 } as const;

const FLOW_READ = /* glsl */ `
uniform sampler2D uFlow;
uniform float uNose;
const vec2 GRID = vec2(${f(FLOW.columns)}, ${f(FLOW.rows)});
vec3 flowAt(float free, float impact) {
  vec2 at = vec2((free / uNose - ${f(FLOW.from)}) / ${f(FLOW.to - FLOW.from)}, sqrt(impact / uNose / ${f(FLOW.widest)}));
  vec2 push = textureLod(uFlow, (at * (GRID - 1.) + .5) / GRID, 0.).xy * uNose;
  return vec3(free - push.x, impact + push.y, push.x);
}
`;

export const WIND_VERTEX = /* glsl */ `
attribute vec4 aSeed;
attribute vec3 aLook;
uniform float uTravel;
varying vec2 vAt;
varying vec3 vTone;
varying vec2 vShape;
${STRETCHED}
${FLOW_READ}
${BESIDE_THE_EARTH}
float shieldShare(vec3 place) {
  float angle = min(atan(length(place.yz), -place.x), 2.9);
  return length(place) / (uNose * pow(2. / (1. + cos(angle)), .6));
}
float overTheShield(vec3 place) {
  vec3 toEye = normalize(cameraPosition);
  vec3 ray = place - cameraPosition;
  vec3 spot = cameraPosition - ray * (dot(cameraPosition, toEye) / dot(ray, toEye));
  return smoothstep(.9, 1.06, shieldShare(spot));
}
vec4 streakAt(float free) {
  vec3 flow = flowAt(free, aSeed.y);
  float heat = smoothstep(.05, .3, flow.z / uNose);
  float shake = heat * .26 * aLook.y;
  float turn = aSeed.z + heat * .03 * sin(free * .7 + aSeed.w * 40.);
  float wide = flow.y + shake * (1. + sin(free * .9 + aSeed.w * 90.));
  return vec4(flow.x + shake * sin(free * .8 + aSeed.w * 60.), wide * cos(turn), wide * sin(turn), heat);
}
vec3 closeBy(float back) {
  vec3 toEye = normalize(cameraPosition);
  float deep = mix(5., 17., aSeed.w);
  float x = mod(aSeed.x + uTravel - back - cameraPosition.x, 52.) - 26.;
  return cameraPosition - toEye * deep + vec3(x, (fract(aSeed.z * 7.3) - .5) * deep * .62, 0.);
}
void main() {
  float free = ${f(WIND_RANGE_RE.from)} + mod(aSeed.x + uTravel, ${f(WIND_RANGE_RE.long)});
  float ends = smoothstep(${f(WIND_RANGE_RE.from)}, ${f(WIND_RANGE_RE.from + 8)}, free)
    * smoothstep(${f(WIND_RANGE_RE.from + WIND_RANGE_RE.long)}, ${f(WIND_RANGE_RE.from + WIND_RANGE_RE.long - 24)}, free);
  vec4 head = streakAt(free);
  vec4 tail = streakAt(free - aLook.x * (1. - .45 * head.w));
  if (aLook.z > .5) {
    head = vec4(closeBy(0.), 0.);
    tail = vec4(head.xyz - vec3(aLook.x * 1.4, 0., 0.), 0.);
    ends = .16 * smoothstep(1.02, 1.2, shieldShare(cameraPosition));
  }
  mat4 toClip = projectionMatrix * modelViewMatrix;
  vec4 front = toClip * vec4(head.xyz, 1.);
  vec4 back = toClip * vec4(tail.xyz, 1.);
  float isFront = step(0., position.x);
  vec4 here = mix(back, front, isFront);
  float wide = mix(.026, .017, aLook.z) * pixelsAt(here.w);
  float least = max(.52, uView.y / 1600.);
  float core = max(wide, least);
  float reach = core * 2.2 + .6;
  float shown = min(wide / least, 1.);
  float nearEye = max(smoothstep(6., 22., front.w), aLook.z);
  float heat = head.w;
  vec3 calm = mix(${tone('#cfe0ff')}, ${tone(FIELD.windLine)}, .35 + .5 * aSeed.w);
  vec3 hot = mix(${tone(FIELD.shock)}, ${tone(FIELD.windParticle)}, aSeed.w * .7);
  float cools = smoothstep(46., 6., head.x);
  vTone = mix(calm * .95, hot * 1.15, heat * cools) * ends * shown * nearEye * (.22 + .95 * aSeed.w * aSeed.w);
  vTone *= clearOfTheEarth(head.xyz) * mix(.06, 1., max(overTheShield(head.xyz), aLook.z)) * (1. + heat * cools * .7);
  vShape = vec2(core, reach);
  vAt = vec2(position.x, position.y * reach);
  vec2 run = (front.xy / front.w - back.xy / back.w) * uView;
  vec2 way = normalize(run + vec2(1e-6, 0.));
  here.xy += (vec2(-way.y, way.x) * position.y * reach + way * position.x * core) / uView * 2. * here.w;
  gl_Position = ends * shown < .004 ? vec4(2., 2., 2., 1.) : here;
}
`;

export const WIND_FRAGMENT = /* glsl */ `
varying vec2 vAt;
varying vec3 vTone;
varying vec2 vShape;
void main() {
  float away = vAt.y / vShape.x;
  float along = vAt.x * .5 + .5;
  float light = exp(-away * away * 1.2) * along * along * smoothstep(1., .94, along);
  gl_FragColor = vec4(vTone * light, 1.);
}
`;
