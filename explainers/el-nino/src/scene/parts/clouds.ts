import {
  Color,
  DataTexture,
  FloatType,
  Mesh,
  PlaneGeometry,
  RGBAFormat,
  RedFormat,
  Vector3,
  Vector4,
} from 'three';
import type { Camera, Texture } from 'three';
import type { Steps } from '@core/scene/pacing';
import { AIR } from '../../theme';
import { CLOUD_KEY_DIRECTION, LAYERS, RIM_DIRECTION } from '../constants';
import type { DrawnOcean } from '../drawnOcean';
import { instancesOf } from '../geometry/attributes';
import {
  HOMES,
  createHomes,
  placeFairClouds,
  hiddenFromSun,
  placeLocalClouds,
  placeTowers,
} from './cloudHomes';
import type { CloudHome } from './cloudHomes';
import { cloudPuffs } from './cloudPuffs';
import type { Puff } from './cloudPuffs';
import { puffLights } from './puffLights';
import { SEE_THROUGH, shaded } from './context';
import type { PartContext } from './context';
import { OCEAN_GLSL } from './fields';

const VERTEX = /* glsl */ `
${OCEAN_GLSL}
uniform sampler2D uPuffs;
uniform sampler2D uOrder;
uniform vec4 uHomes[${HOMES}];
uniform vec4 uShapes[${HOMES}];
varying vec2 vUv;
varying vec4 vLook;
varying vec3 vSpot;
varying vec3 vStand;
varying vec3 vRight;
varying vec3 vUpward;
varying vec3 vToward;
varying float vHidden;
varying vec3 vGlow;
void main() {
  int puff = int(texelFetch(uOrder, ivec2(gl_InstanceID, 0), 0).r + .5);
  vec4 at = texelFetch(uPuffs, ivec2(puff, 0), 0);
  vec4 look = texelFetch(uPuffs, ivec2(puff, 1), 0);
  vec4 glow = texelFetch(uPuffs, ivec2(puff, 2), 0);
  int home = int(at.w + .5);
  vec4 place = uHomes[home];
  vec4 shape = uShapes[home];
  float breath = 1. + .04 * sin(uTime * .4 + look.z * 40.);
  vec2 size = look.xy * shape.x * mix(.35, 1., shape.z) * breath;
  vec3 middle = place.xyz + at.xyz * vec3(shape.x, shape.y, shape.x);
  vec4 world = modelMatrix * vec4(middle, 1.);
  vToward = normalize(cameraPosition - world.xyz);
  vRight = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]));
  vUpward = normalize(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]));
  vUv = position.xy * 2.;
  float reach = 1.18;
  vec3 off = (vRight * vUv.x * size.x + vUpward * vUv.y * size.y) * reach;
  vUv *= reach;
  off.y *= uRelief;
  world.xyz += off;
  vSpot = middle + off;
  vStand = (vSpot - place.xyz) / vec3(shape.x, max(shape.y, .01), shape.x);
  vHidden = shape.w;
  vGlow = vec3(glow.xy, vSpot.y - place.y);
  vLook = vec4(look.z, look.w, shape.z, size.x);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
${OCEAN_GLSL}
uniform sampler2D uBillows;
uniform vec3 uLit;
uniform vec3 uShade;
uniform vec3 uSpark;
uniform vec3 uKey;
uniform vec3 uRim;
uniform vec4 uFlash;
varying vec2 vUv;
varying vec4 vLook;
varying vec3 vSpot;
varying vec3 vStand;
varying vec3 vRight;
varying vec3 vUpward;
varying vec3 vToward;
varying float vHidden;
varying vec3 vGlow;
void main() {
  float far = length(vUv);
  if (far > 1.18) discard;
  float thin = vLook.y;
  vec2 seed = vec2(vLook.x * 17.3, vLook.x * 9.7);
  vec2 lie = vUv * vec2(mix(1., .95, thin), mix(1., .8, thin));
  vec4 broad = texture2D(uBillows, lie * .13 * (1. + vLook.w * .5) + seed + vec2(uTime * .0012, 0.));
  vec4 fine = texture2D(uBillows, lie * .34 * (1. + vLook.w * .5) - seed.yx + vec2(0., uTime * -.0016));
  float lump = broad.r * .62 + fine.r * .38;
  float wisp = broad.g * .55 + fine.g * .45;
  float edge = 1. - far - mix((1. - lump) * .46, (1. - wisp) * .85, thin);
  float alpha = smoothstep(0., mix(.27, .5, thin), edge) * mix(1., .62, thin);
  alpha *= smoothstep(0., .5, vLook.z) * smoothstep(.01, .12, uRelief);
  alpha *= smoothstep(-.1, .06, vGlow.z + (lump - .5) * .24);
  if (alpha < .004) discard;

  vec2 slope = (broad.ba - .5) * 1.5 + (fine.ba - .5) * 1.5;
  vec2 lean = vUv * .7 - slope * mix(1., .35, thin);
  vec3 ball = vRight * lean.x + vUpward * lean.y + vToward * sqrt(max(1. - dot(lean, lean), .06));
  vec3 outward = normalize(vec3(vStand.x, mix(0., .6, smoothstep(.5, 1., vStand.y)), vStand.z) + .001);
  vec3 normal = normalize(mix(ball, outward, .42));

  float height = clamp(vStand.y, 0., 1.);
  float open = vGlow.x * (1. - vHidden * (1. - smoothstep(.55, .95, height)));
  float crevice = smoothstep(.16, .7, lump);
  float turned = dot(normal, uKey) * .5 + .5;
  float sun = smoothstep(.3, 1.02, turned + (lump - .5) * .34) * mix(.14, 1., open);
  sun = mix(sun, .22 + .5 * open * crevice, thin * .75);
  float sky = vGlow.y * (.6 + .4 * normal.y);
  vec3 dark = uShade * mix(.36, 1., sky) * mix(.7, 1.12, crevice);
  vec3 cool = mix(uShade, uLit, .42) * vec3(.84, .95, 1.16);
  vec3 warm = uLit * vec3(.9, .83, .75) * mix(.74, 1.04, crevice);
  vec3 colour = mix(dark, cool, smoothstep(0., .34, sun));
  colour = mix(colour, warm, smoothstep(.22, .66, sun));
  colour = mix(colour, uLit * 1.04, smoothstep(.58, 1., sun) * crevice);
  colour *= mix(mix(.72, .94, thin), 1., smoothstep(.1, .8, dot(ball, vToward)));
  colour *= mix(.58, 1., smoothstep(-.05, .55, vGlow.z));
  vec3 sea = temperatureColour(surfaceC(vSpot.x, vSpot.z));
  colour += sea * (.6 - .6 * normal.y) * exp(-max(vGlow.z, 0.) / .6) * .22 * uTemperature;
  float lining = (1. - smoothstep(0., .22, edge)) * max(dot(normal, uRim), 0.);
  colour += vec3(.62, .76, .95) * lining * .5;
  vec3 off = (vSpot - uFlash.xyz) / vec3(1.15, 1.4, 1.15);
  colour += uSpark * uFlash.w * exp(-dot(off, off) * 2.6) * (.25 + .7 * lump);
  gl_FragColor = vec4(dimmed(colour), alpha);
  #include <colorspace_fragment>
}
`;

const PUFF_SHARE = { full: 1, software: 0.5 } as const;
const ROWS = 3;
const PUFF_LIGHT_DIRECTION = new Vector3(...CLOUD_KEY_DIRECTION).normalize().toArray();

export interface Clouds {
  readonly mesh: Mesh;
  readonly homes: readonly CloudHome[];
  readonly flash: Vector4;
  set(ocean: DrawnOcean, clock: number): void;
}

function* puffTexture(puffs: readonly Puff[]): Steps<DataTexture> {
  const places = puffs.flatMap(({ at, home }) => [...at, home]);
  const looks = puffs.flatMap(({ size, seed, thin }) => [...size, seed, thin]);
  const lights = (yield* puffLights(puffs, PUFF_LIGHT_DIRECTION)).flatMap(({ sun, sky }) => [
    sun,
    sky,
    0,
    0,
  ]);
  const values = Float32Array.from([...places, ...looks, ...lights]);
  const texture = new DataTexture(values, puffs.length, ROWS, RGBAFormat, FloatType);
  texture.needsUpdate = true;
  return texture;
}

function orderTexture(count: number): DataTexture {
  const values = Float32Array.from({ length: count }, (_, index) => index);
  const texture = new DataTexture(values, count, 1, RedFormat, FloatType);
  texture.needsUpdate = true;
  return texture;
}

function farthestFirst(
  puffs: readonly Puff[],
  homes: readonly CloudHome[],
  order: DataTexture,
): (camera: Camera) => void {
  const depths = new Float32Array(puffs.length);
  const ranked = puffs.map((_, index) => index);
  const eye = new Vector3();
  return (camera) => {
    camera.getWorldDirection(eye);
    puffs.forEach(({ at, home }, index) => {
      const { x, y, z, foot, height } = homes[home];
      depths[index] =
        (x + at[0] * foot) * eye.x + (y + at[1] * height) * eye.y + (z + at[2] * foot) * eye.z;
    });
    ranked.sort((one, other) => depths[other] - depths[one]);
    (order.image.data as Float32Array).set(ranked);
    order.needsUpdate = true;
  };
}

export function* buildClouds(context: PartContext, billows: Texture): Steps<Clouds> {
  const puffs = cloudPuffs(PUFF_SHARE[context.software ? 'software' : 'full']);
  const geometry = instancesOf(new PlaneGeometry(1, 1), puffs.length, {});
  const order = context.tracker.track(orderTexture(puffs.length));
  const homes = createHomes();
  const places = homes.map(() => new Vector4());
  const shapes = homes.map(() => new Vector4());
  const flash = new Vector4(0, 0, 0, 0);
  const material = shaded(
    context,
    'stormClouds',
    {
      uPuffs: { value: context.tracker.track(yield* puffTexture(puffs)) },
      uOrder: { value: order },
      uBillows: { value: billows },
      uHomes: { value: places },
      uShapes: { value: shapes },
      uLit: { value: new Color(AIR.cloudLit) },
      uShade: { value: new Color(AIR.cloudShade) },
      uSpark: { value: new Color(AIR.lightning) },
      uKey: { value: new Vector3(...CLOUD_KEY_DIRECTION).normalize() },
      uRim: { value: new Vector3(...RIM_DIRECTION).normalize() },
      uFlash: { value: flash },
    },
    { vertexShader: VERTEX, fragmentShader: FRAGMENT, ...SEE_THROUGH },
  );
  const mesh = new Mesh(context.tracker.track(geometry), material);
  mesh.name = 'clouds';
  mesh.frustumCulled = false;
  mesh.renderOrder = LAYERS.clouds;
  const sort = farthestFirst(puffs, homes, order);
  mesh.onBeforeRender = (_renderer, _scene, camera) => sort(camera);
  return {
    mesh,
    homes,
    flash,
    set(ocean, clock) {
      placeTowers(homes, ocean);
      placeFairClouds(homes, ocean, clock);
      placeLocalClouds(homes, ocean);
      homes.forEach((home, index) => {
        const { x, y, z, foot, height, shown } = home;
        places[index].set(x, y, z, 0);
        shapes[index].set(foot, height, shown, hiddenFromSun(home, homes));
      });
      context.fields.uniforms.uStorms.value.forEach((shadow, index) => {
        shadow.set(homes[index].x, homes[index].z, homes[index].foot, 1);
      });
    },
  };
}
