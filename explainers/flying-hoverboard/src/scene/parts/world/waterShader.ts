import { glslFloat } from '@core/scene/shaderPatch';
import { lampSpots } from './platform';
import { CENTRE, PLATFORM, TERRACE_Y } from './site';
import { RIM_GLSL } from './rim';
import { SKY_DOME } from './sky';
import { MIST_GLSL } from './shading';

const f = (value: number) => glslFloat(value, 4);

export const WATER = {
  flow: 0.9,
  ripples: { scale: [1 / 7, 1 / 2.3], drift: [1, 1.6], gain: [0.16, 0.08], fade: [40, 420] },
  streaks: { along: 0.012, across: 0.09, slick: [0.45, 0.78], calm: 0.8 },
  fresnel: { base: 0.04, power: 5 },
  skyCurve: 0.6,
  heel: { offset: -46, top: 132, soft: 16 },
  toe: { offset: 92, top: 42, soft: 10 },
  hazeReach: [40, 420],
  shallow: 0.35,
  foam: { from: 0.6, to: 0.9, mask: 0.75, noise: 0.55, bias: 0.4, fade: [80, 520] },
  wake: {
    reach: 3.2,
    core: 2.2,
    flatten: 0.85,
    darken: 0.4,
    wavelength: 0.85,
    speed: 1.3,
    amplitude: 0.5,
    trail: 0.45,
    lag: 0.25,
    start: [0.3, 1.6],
  },
  rim: { wide: 0.012, sharp: 0.0015, glow: 0.8, sparkle: 1.3, pool: 0.35 },
  warm: { windows: [23, 35], wide: 0.006, sharp: 0.001, glow: 0.5, sparkle: 0.9 },
} as const;

const { ripples, streaks, fresnel, heel, toe, foam, wake, rim, warm } = WATER;

const WINDOW_Y = TERRACE_Y + CENTRE.plinth + (CENTRE.glass.from + CENTRE.glass.to) / 2;
const WARM_POINTS: readonly (readonly [number, number, number])[] = [
  ...warm.windows.map((x) => [x, WINDOW_Y, CENTRE.z[0]] as const),
  ...lampSpots().map(([x, z]) => [x, PLATFORM.lamps.height, z] as const),
];
const WARM_GLSL = WARM_POINTS.map((point) => `vec3(${point.map(f).join(', ')})`).join(', ');

export const WATER_VERTEX = /* glsl */ `
#include <fog_pars_vertex>
attribute float offset;
uniform vec4 uRiverRange;
varying vec3 vWorld;
varying vec2 vRiver;
varying float vOffset;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vOffset = offset;
  vRiver = vec2((world.x - uRiverRange.x) * uRiverRange.y, (offset + uRiverRange.z) * uRiverRange.w);
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

export const WATER_FRAGMENT = /* glsl */ `
#include <fog_pars_fragment>
${MIST_GLSL}
${RIM_GLSL}
uniform sampler2D uRipples;
uniform sampler2D uRiver;
uniform float uTime;
uniform vec4 uWake;
uniform vec2 uHeading;
uniform vec3 uBody;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec4 uBand;
uniform vec4 uLine;
uniform vec3 uHeel;
uniform vec3 uToe;
uniform vec3 uFoam;
uniform vec3 uWarm;
const vec3 warmPoints[${WARM_POINTS.length}] = vec3[](${WARM_GLSL});
varying vec3 vWorld;
varying vec2 vRiver;
varying float vOffset;

vec3 sky(vec3 ray) {
  float up = clamp(ray.y, 0.0, 1.0);
  vec3 colour = mix(uHorizon, uZenith, pow(up, ${f(WATER.skyCurve)}));
  colour = mix(colour, uBand.rgb, exp(-up * ${f(SKY_DOME.bandFalloff)}) * uBand.a);
  return mix(colour, uLine.rgb, exp(-up * ${f(SKY_DOME.lineFalloff)}) * uLine.a);
}

vec3 wall(vec3 colour, vec3 ray, float face, float top, float soft, vec3 rock) {
  float reach = (face - vOffset) / ray.z;
  if (abs(ray.z) < 0.001 || reach <= 0.0) return colour;
  float rise = ray.y * reach;
  float cover = 1.0 - smoothstep(top - soft, top + soft, rise);
  vec3 hazed = mix(rock, uHorizon, smoothstep(${f(WATER.hazeReach[0])}, ${f(WATER.hazeReach[1])}, reach));
  return mix(colour, hazed, cover);
}

vec3 reflection(vec3 ray) {
  vec3 colour = sky(ray);
  colour = wall(colour, ray, ${f(heel.offset)}, ${f(heel.top)}, ${f(heel.soft)}, uHeel);
  return wall(colour, ray, ${f(toe.offset)}, ${f(toe.top)}, ${f(toe.soft)}, uToe);
}

vec2 wakeSlope(vec2 slope, out float core) {
  vec2 side = vec2(-uHeading.y, uHeading.x);
  vec2 rel = vWorld.xz - uWake.xy + uHeading * uWake.w * ${f(wake.lag)};
  float along = dot(rel, uHeading);
  float stretch = 1.0 + uWake.w * ${f(wake.trail)} * (1.0 - smoothstep(-1.0, 1.0, along));
  vec2 local = vec2(along / stretch, dot(rel, side));
  float radius = length(local);
  float envelope = uWake.z * exp(-radius / ${f(wake.reach)});
  core = uWake.z * exp(-radius * radius / ${f(wake.core * wake.core)});
  float phase = radius * ${f((2 * Math.PI) / wake.wavelength)} - uTime * ${f(((2 * Math.PI) / wake.wavelength) * wake.speed)};
  float wave = sin(phase) * envelope * smoothstep(${f(wake.start[0])}, ${f(wake.start[1])}, radius);
  vec2 outward = (local.x * uHeading + local.y * side) / max(radius, 0.001);
  return slope * (1.0 - core * ${f(wake.flatten)}) + outward * wave * ${f(wake.amplitude)};
}

void main() {
  vec2 p = vWorld.xz;
  float distanceToEye = length(cameraPosition - vWorld);
  float drift = uTime * ${f(WATER.flow)};
  vec4 broad = texture2D(uRipples, (p - vec2(drift * ${f(ripples.drift[0])}, 0.0)) * ${f(ripples.scale[0])});
  vec4 fine = texture2D(uRipples, (p - vec2(drift * ${f(ripples.drift[1])}, 0.0)) * ${f(ripples.scale[1])});
  float streak = texture2D(uRipples, vec2((p.x - drift) * ${f(streaks.along)}, p.y * ${f(streaks.across)})).a;
  vec4 river = texture2D(uRiver, vRiver);
  float slick = smoothstep(${f(streaks.slick[0])}, ${f(streaks.slick[1])}, streak * 0.6 + river.g * 0.4);
  float near = 1.0 - smoothstep(${f(ripples.fade[0])}, ${f(ripples.fade[1])}, distanceToEye) * 0.7;
  vec2 slope = ((broad.xy - 0.5) * ${f(ripples.gain[0])} + (fine.xy - 0.5) * ${f(ripples.gain[1])} * near) * 2.0;
  slope *= 1.0 - slick * ${f(streaks.calm)};
  float core;
  slope = wakeSlope(slope, core);
  vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));
  vec3 view = normalize(cameraPosition - vWorld);
  float facing = max(dot(normal, view), 0.0);
  float mirror = ${f(fresnel.base)} + (1.0 - ${f(fresnel.base)}) * pow(1.0 - facing, ${f(fresnel.power)});
  vec3 ray = reflect(-view, normal);
  ray.y = abs(ray.y);
  vec3 body = uBody * (1.0 + river.b * ${f(WATER.shallow)}) * (1.0 - core * ${f(wake.darken)});
  vec3 colour = mix(body, reflection(ray), clamp(mirror * (1.0 - core * 0.5), 0.0, 1.0));
  float fadeFoam = 1.0 - smoothstep(${f(foam.fade[0])}, ${f(foam.fade[1])}, distanceToEye);
  float froth = smoothstep(${f(foam.from)}, ${f(foam.to)}, river.r * ${f(foam.mask)} + broad.b * ${f(foam.noise)} - ${f(foam.bias)});
  colour = mix(colour, uFoam, froth * fadeFoam * step(0.01, river.r));
  vec2 glow = rimLight(vWorld, vec3(0.0, 1.0, 0.0), view, ${f(rim.wide)});
  vec2 spark = rimLight(vWorld, normal, view, ${f(rim.sharp)});
  colour += uRimColour * (glow.x * ${f(rim.glow)} + spark.x * ${f(rim.sparkle)} + glow.y * ${f(rim.pool)});
  for (int index = 0; index < ${WARM_POINTS.length}; index++) {
    vec3 toLamp = warmPoints[index] - vWorld;
    colour += uWarm * (glint(toLamp, vec3(0.0, 1.0, 0.0), view, ${f(warm.wide)}) * ${f(warm.glow)} + glint(toLamp, normal, view, ${f(warm.sharp)}) * ${f(warm.sparkle)});
  }
  gl_FragColor = vec4(colour, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb = applyMist(gl_FragColor.rgb, vWorld);
  #include <fog_fragment>
}
`;
