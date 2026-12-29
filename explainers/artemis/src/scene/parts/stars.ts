import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Matrix3,
  Matrix4,
  Points,
  Quaternion,
  Vector3,
} from 'three';
import { FULL_TURN } from '@core/math';
import { seededRandom } from '@core/random';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { AssemblyState } from '../../ids';
import { EARTH_RADIUS_KM, MOON_RADIUS_KM } from '../../model/scale';
import { LAYERS } from '../constants';
import { BAND_TILT } from '../shaders/domeShader';
import { f } from '../shaders/glsl';
import { level, shaded } from './context';
import type { PartContext, SceneUnit } from './context';

const STARS = 1800;
const SEED = 1969;
const AXES = 3;
const BAND = { share: 0.42, width: 0.24, tilt: BAND_TILT } as const;

const OVER_MAP = new Matrix3().setFromMatrix4(
  new Matrix4().makeRotationFromQuaternion(
    new Quaternion().setFromUnitVectors(
      new Vector3(0, Math.cos(BAND.tilt), Math.sin(BAND.tilt)),
      new Vector3(0.35, -0.42, 0.86).normalize(),
    ),
  ),
);

const VERTEX = /* glsl */ `
attribute float aBright;
uniform mat3 uSpace;
uniform vec3 uUp;
uniform vec3 uSun;
uniform vec3 uMoon;
uniform float uMoonKm;
uniform float uHeightKm;
uniform float uStars;
uniform float uDots;
varying vec3 vTone;
const float R_KM = ${f(EARTH_RADIUS_KM)};
void main() {
  vec3 way = uSpace * position;
  float mu = dot(way, uUp);
  float low = (R_KM + uHeightKm) * length(cross(way, uUp)) - R_KM;
  float clear = mu > 0. ? 1. : smoothstep(12., 75., low);
  clear *= mu > 0. && uHeightKm < 60. ? smoothstep(0., .25, mu) : 1.;
  float aside = uMoonKm * length(cross(way, uMoon));
  clear *= dot(way, uMoon) > 0. ? step(${f(MOON_RADIUS_KM)}, aside) : 1.;
  clear *= 1. - smoothstep(.9, .99, dot(way, uSun));
  float size = 1.1 + 1.9 * aBright;
  gl_PointSize = size * uDots;
  float warmth = fract(position.x * 91.7);
  vTone = mix(vec3(.72, .84, 1.), vec3(1., .87, .72), warmth * warmth) * (.4 + 1.8 * aBright) * clear * uStars;
  vec4 place = projectionMatrix * vec4(mat3(viewMatrix) * way, 1.);
  gl_Position = clear * uStars < .01 ? vec4(2., 2., 2., 1.) : place.xyww;
}
`;

const FRAGMENT = /* glsl */ `
varying vec3 vTone;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  gl_FragColor = vec4(vTone * smoothstep(1., .15, r), 1.);
  #include <colorspace_fragment>
}
`;

function starField(): BufferGeometry {
  const random = seededRandom(SEED);
  const places = new Float32Array(STARS * AXES);
  const bright = new Float32Array(STARS);
  const [cos, sin] = [Math.cos(BAND.tilt), Math.sin(BAND.tilt)];
  for (let star = 0; star < STARS; star += 1) {
    const round = random() * FULL_TURN;
    const banded = random() < BAND.share;
    const rise = banded ? (random() + random() - 1) * BAND.width : 2 * random() - 1;
    const wide = Math.sqrt(1 - rise * rise);
    const [x, y, z] = [wide * Math.cos(round), rise, wide * Math.sin(round)];
    places.set([x, y * cos - z * sin, y * sin + z * cos], star * AXES);
    bright[star] = (banded ? 0.45 : 1) * random() ** 3.6;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(places, AXES));
  geometry.setAttribute('aBright', new BufferAttribute(bright, 1));
  return geometry;
}

export interface Stars extends SceneUnit {
  readonly points: Points;
}

export function buildStars(context: PartContext): Stars {
  const uSpace = context.air.space;
  const uDots = level(1);
  const material = shaded(
    context,
    UNDIMMED_GROUP,
    { uSpace, uMoon: context.air.moon.way, uMoonKm: context.air.moon.km, uDots },
    {
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    },
  );
  const points = new Points(context.tracker.track(starField()), material);
  points.name = 'stars';
  points.frustumCulled = false;
  points.raycast = () => undefined;
  points.renderOrder = LAYERS.stars;
  points.onBeforeRender = (renderer) => {
    uDots.value = renderer.getPixelRatio();
  };
  return {
    points,
    setState({ sky, map }: AssemblyState) {
      const [right, up, toViewer] = sky.axes;
      if (map) uSpace.value.copy(OVER_MAP);
      else uSpace.value.set(...right, ...up, ...toViewer);
      points.visible = context.air.uniforms.uStars.value > 0;
    },
  };
}
