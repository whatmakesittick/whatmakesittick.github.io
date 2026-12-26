import { AdditiveBlending, BufferAttribute, BufferGeometry, Points } from 'three';
import type { IUniform, Texture } from 'three';
import { FULL_TURN, toRadians } from '@core/math';
import { seededRandom } from '@core/random';
import type { Random } from '@core/random';
import { STRUCTURE_GROUP } from '@core/scene/materials';
import { geographic } from '../../model/scale';
import { EARTH } from '../../theme';
import { LAYERS } from '../constants';
import { readCities } from '../geometry/earthData';
import type { City } from '../geometry/earthData';
import { shaded } from './context';
import type { PartContext } from './context';
import { EARTH_GLSL, toneOf } from './glsl';

const SEED = 512;
const SUBURBS = { fewest: 4, most: 30, reachDeg: 2.4, size: 0.34 } as const;
const AXES = 3;

const VERTEX = /* glsl */ `
${EARTH_GLSL}
attribute float aSize;
uniform sampler2D uWorld;
uniform float uPixel;
uniform float uDensity;
uniform float uPresence;
varying float vLight;
varying float vCore;
const float SPREAD = 4.5;
const float NEARER = 1.2;
void main() {
  vec3 out3 = normalize(mat3(modelMatrix) * position);
  vec4 world = modelMatrix * vec4(position * (RADIUS + .03), 1.);
  vec4 seen = viewMatrix * world;
  gl_Position = projectionMatrix * seen;
  vec2 at = vec2(atan(position.y, position.x) * .1591549 + .5, asin(clamp(position.z, -1., 1.)) * .3183099 + .5);
  float land = smoothstep(.3, .7, textureLod(uWorld, at, 0.).r);
  float night = smoothstep(.015, -.13, dot(out3, SUN));
  float facing = dot(out3, normalize(cameraPosition - world.xyz));
  float unit = uPixel * -seen.z;
  float across = (.028 + .16 * aSize * aSize) / unit;
  float size = clamp(across * SPREAD, 1.6, 48.);
  float suburb = step(aSize, .2);
  vLight = night * smoothstep(.02, .3, facing) * mix(1., land * .75, suburb) * uPresence;
  vLight *= (.35 + 1.15 * aSize) * clamp(across * SPREAD / 1.6, .12, 1.);
  vCore = mix(1.3, 3.6, aSize);
  gl_PointSize = size * uDensity;
  gl_Position.z = (projectionMatrix * (seen + vec4(0., 0., NEARER, 0.))).z * seen.z / (seen.z + NEARER);
  if (vLight < .004) gl_Position = vec4(2., 2., 2., 1.);
}
`;

const FRAGMENT = /* glsl */ `
varying float vLight;
varying float vCore;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  float soft = max(1. - r, 0.);
  float light = pow(soft, 2.2) * .16 + pow(soft, 7.) * vCore * .8;
  vec3 tone = mix(${toneOf(EARTH.city)}, vec3(1., .86, .66), pow(soft, 4.));
  gl_FragColor = vec4(tone * light * vLight, 1.);
  #include <colorspace_fragment>
}
`;

function nearby({ at: [lonE, latN] }: City, random: Random): readonly [number, number] {
  const reach = SUBURBS.reachDeg * random() ** 1.7;
  const turn = random() * FULL_TURN;
  const north = Math.sin(turn) * reach;
  return [lonE + (Math.cos(turn) * reach) / Math.cos(toRadians(latN)), latN + north];
}

function lights(cities: readonly City[]) {
  const random = seededRandom(SEED);
  return cities.flatMap((city) => {
    const count = Math.round(SUBURBS.fewest + (SUBURBS.most - SUBURBS.fewest) * city.size);
    const suburbs = Array.from({ length: count }, () => ({
      at: nearby(city, random),
      size: SUBURBS.size * random() * (0.25 + 0.3 * city.size),
    }));
    return [{ at: city.at, size: 0.21 + city.size * 0.79 }, ...suburbs];
  });
}

export interface Cities {
  readonly points: Points;
}

export function buildCities(
  context: PartContext,
  base64: string,
  landMap: Texture,
  presence: IUniform<number>,
): Cities {
  const all = lights(readCities(base64));
  const geometry = context.tracker.track(new BufferGeometry());
  const spots = all.flatMap(({ at: [lonE, latN] }) => geographic(latN, lonE));
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(spots), AXES));
  const sizes = new Float32Array(all.map(({ size }) => size));
  geometry.setAttribute('aSize', new BufferAttribute(sizes, 1));
  const material = shaded(
    context,
    STRUCTURE_GROUP,
    { uWorld: { value: landMap }, uPresence: presence },
    {
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    },
  );
  const points = new Points(geometry, material);
  points.name = 'cities';
  points.renderOrder = LAYERS.cities;
  points.frustumCulled = false;
  return { points };
}
