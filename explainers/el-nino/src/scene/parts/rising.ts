import { Color, Mesh, PlaneGeometry } from 'three';
import { smoothstep } from '@core/math';
import { glslFloat } from '@core/scene/shaderPatch';
import { BAY, BEFORE_GLASS, UPWELLING_X } from '../../model/layout';
import { UNITS_PER_LAYER_METRE } from '../../model/scale';
import { LAYERS } from '../constants';
import type { DrawnOcean } from '../drawnOcean';
import { instancesOf } from '../geometry/attributes';
import { SEE_THROUGH, shaded, spotlightOn } from './context';
import type { PartContext } from './context';
import { ARROW_GLSL, OCEAN_GLSL, SCREEN_GLSL } from './fields';
import { temperatureBytes } from './palette';

interface Stream {
  readonly x: number;
  readonly z: number;
  readonly arrows: number;
  readonly width: number;
  readonly opacity: number;
  readonly offshore: number;
}

const COAST_Z = BAY.south + BEFORE_GLASS;
const STREAMS: readonly Stream[] = [
  { x: UPWELLING_X + 0.06, z: COAST_Z + 0.03, arrows: 4, width: 0.16, opacity: 1, offshore: 0.55 },
  { x: UPWELLING_X - 0.27, z: COAST_Z, arrows: 3, width: 0.12, opacity: 0.85, offshore: 0.55 },
  { x: 3.1, z: BEFORE_GLASS, arrows: 3, width: 0.11, opacity: 0.62, offshore: 0.1 },
  { x: 5.6, z: BEFORE_GLASS, arrows: 3, width: 0.11, opacity: 0.62, offshore: 0.1 },
  { x: 7.9, z: BEFORE_GLASS, arrows: 3, width: 0.11, opacity: 0.62, offshore: 0.1 },
];
const FROM_M = 110;
const TO_M = 10;
const ARROW_SHARE = 0.27;
const BEND = { climb: 1.7, away: 3.4 } as const;
const STEPS_ALONG = 12;
const CLIMBS_PER_SECOND = 0.17;
const PALER = 0.12;
const STAGGER = 0.37;
const BYTE = 255;

const f = (value: number) => glslFloat(value, 4);

const VERTEX = /* glsl */ `
${OCEAN_GLSL}
${SCREEN_GLSL}
uniform float uClimb;
uniform float uFlow;
uniform float uSpot;
attribute vec4 aStream;
attribute vec2 aArrow;
varying vec2 vUv;
varying float vShown;
vec3 pathAt(float share) {
  float climbed = 1. - pow(max(1. - share, 0.), ${f(BEND.climb)});
  float metres = mix(${f(FROM_M)}, ${f(TO_M)}, climbed);
  float away = pow(max(share, 0.), ${f(BEND.away)}) * aArrow.y;
  vec3 at = vec3(aStream.x - away, 0., aStream.y);
  at.y = levelAt(waterAt(at.x), at.z) - metres * ${f(UNITS_PER_LAYER_METRE)};
  return at;
}
void main() {
  float share = fract(aArrow.x + uClimb);
  float along = position.y + .5;
  float spot = clamp(share + (along - .5) * ${f(ARROW_SHARE)}, 0., 1.);
  vec3 at = pathAt(spot);
  vec2 ahead = normalize(pathAt(spot + .01).xy - pathAt(spot - .01).xy);
  vec4 world = modelMatrix * vec4(at, 1.);
  float wide = max(aStream.z, pixelAt(world.xyz) * 4.) * (1. + .25 * uSpot);
  world.xy += vec2(ahead.y, -ahead.x) * position.x * 2. * wide;
  vUv = vec2(along, position.x * 2.);
  vShown = mix(aStream.w, 1., uSpot) * smoothstep(.02, .2, share) * smoothstep(.98, .8, share) * mix(.72, 1., uFlow) * uFade;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
${OCEAN_GLSL}
${ARROW_GLSL}
uniform vec3 uColour;
varying vec2 vUv;
varying float vShown;
void main() {
  float trail = mix(.12, 1., smoothstep(0., .55, vUv.x));
  float whole = arrowAt(vUv, .5);
  float inside = arrowAt(vec2(vUv.x * 1.09 - .02, vUv.y * 1.62), .54);
  float shade = exp(-pow(abs(vUv.y) / (.35 + .5 * vUv.x), 4.)) * smoothstep(0., .4, vUv.x) * smoothstep(1., .85, vUv.x) * .28;
  float alpha = max(whole * trail, shade) * vShown;
  if (alpha < .004) discard;
  vec3 paint = mix(vec3(1., .99, .95), uColour, inside);
  gl_FragColor = vec4(dimmed(mix(vec3(.01, .05, .1), paint, clamp(whole * trail * 1.4, 0., 1.))), alpha);
  #include <colorspace_fragment>
}
`;

export interface RisingWater {
  readonly mesh: Mesh;
  set(ocean: DrawnOcean): void;
  update(deltaSeconds: number, ocean: DrawnOcean): void;
}

export function buildRisingWater(context: PartContext): RisingWater {
  const arrows = STREAMS.flatMap(({ x, z, arrows, width, opacity, offshore }, stream) =>
    Array.from({ length: arrows }, (_, index) => ({
      stream: [x, z, width, opacity],
      arrow: [(index + stream * STAGGER) / arrows, offshore],
    })),
  );
  const geometry = instancesOf(new PlaneGeometry(1, 1, 1, STEPS_ALONG), arrows.length, {
    aStream: [arrows.flatMap(({ stream }) => stream), 4],
    aArrow: [arrows.flatMap(({ arrow }) => arrow), 2],
  });
  const colour = new Color();
  const white = new Color(1, 1, 1);
  const climb = { value: 0.06 };
  const flow = { value: 1 };
  const spot = { value: 0 };
  const material = shaded(
    context,
    'upwelling',
    { uColour: { value: colour }, uClimb: climb, uFlow: flow, uSpot: spot },
    { vertexShader: VERTEX, fragmentShader: FRAGMENT, ...SEE_THROUGH },
  );
  const mesh = new Mesh(context.tracker.track(geometry), material);
  mesh.name = 'upwelling';
  mesh.frustumCulled = false;
  mesh.renderOrder = LAYERS.rising;
  mesh.onBeforeRender = () => {
    spot.value = spotlightOn(context, 'upwelling');
  };
  return {
    mesh,
    set({ risingC, upwelling }) {
      const [red, green, blue] = temperatureBytes(risingC);
      colour.setRGB(red / BYTE, green / BYTE, blue / BYTE, 'srgb').lerp(white, PALER);
      flow.value = smoothstep(upwelling, 0.1, 0.9);
    },
    update(deltaSeconds, { upwelling }) {
      climb.value = (climb.value + deltaSeconds * CLIMBS_PER_SECOND * upwelling) % 1;
    },
  };
}
