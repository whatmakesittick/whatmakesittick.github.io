import {
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  RGBAFormat,
  Vector2,
  Vector4,
} from 'three';
import type { Camera, Texture, WebGLRenderer } from 'three';
import { clamp } from '@core/math';
import type { ResourceTracker } from '@core/scene/resources';
import { glslFloat } from '@core/scene/shaderPatch';
import {
  HALF_WIDTH,
  LEVEL_STRETCH,
  SAMPLE_COUNT,
  UNITS_PER_LAYER_METRE,
  latToZ,
} from '../../model/scale';
import { kelvinAcross } from '../../model/waves';
import { WAVE_LEVEL_CM_PER_METRE } from '../../model/wind';
import { BORDER_RULE } from '../drawnOcean';
import type { DrawnOcean } from '../drawnOcean';
import { TOWERS } from '../constants';
import { COLDEST_C, WARMEST_C, paletteTexture } from './palette';

const STEPS_PER_SAMPLE = 4;
const WIDTH = (SAMPLE_COUNT - 1) * STEPS_PER_SAMPLE + 1;
const ROWS = 2;
const CHANNELS = 4;
const CM_PER_METRE = 100;

const f = (value: number) => glslFloat(value, 6);

const KELVIN_FADE = -Math.log(kelvinAcross(1)) / latToZ(1) ** 2;

export const OCEAN_GLSL = /* glsl */ `
uniform sampler2D uFields;
uniform sampler2D uPalette;
uniform float uTime;
uniform float uTemperature;
uniform float uRelief;
uniform float uFade;
uniform float uPixel;
uniform vec4 uStorms[${TOWERS}];
uniform vec2 uBurst;

vec4 fieldAt(float x, float row) {
  float share = clamp(x / ${f(2 * HALF_WIDTH)} + .5, 0., 1.);
  return texture2D(uFields, vec2((share * ${f(WIDTH - 1)} + .5) / ${f(WIDTH)}, row));
}
vec4 waterAt(float x) { return fieldAt(x, .25); }
vec4 airAt(float x) { return fieldAt(x, .75); }

float kelvinAcross(float z) {
  float north = min(z, 0.);
  return exp(-${f(KELVIN_FADE)} * north * north);
}
float rossbyAcross(float z) {
  float lat = abs(z) / ${f(-latToZ(1))};
  return (.6 + .4 * smoothstep(0., 4., lat)) * (1. - smoothstep(4., 11., lat));
}
float wavesLost(vec4 water, float z) {
  return (kelvinAcross(z) - 1.) * water.g + (rossbyAcross(z) - 1.) * water.b;
}
float depthAt(vec4 water, float z) { return max(water.r + wavesLost(water, z), 1.); }
float levelAt(vec4 water, float z) {
  return (water.a + ${f(WAVE_LEVEL_CM_PER_METRE)} * wavesLost(water, z))
    * ${f((UNITS_PER_LAYER_METRE * LEVEL_STRETCH) / CM_PER_METRE)};
}
float layerY(float depth, float level) {
  float follows = 1. - smoothstep(${f(BORDER_RULE.from)}, ${f(BORDER_RULE.to)}, depth);
  return level * follows - depth * ${f(UNITS_PER_LAYER_METRE)};
}
float galeAt(vec2 at) {
  float across = 1. - smoothstep(.7, 2.3, abs(at.x - uBurst.x));
  return smoothstep(0., .2, uBurst.y) * across * smoothstep(-5.6, -3.4, at.y);
}
float rippleAt(vec2 at) {
  float wind = abs(airAt(at.x).g);
  float rough = galeAt(at);
  float size = .0045 + .0011 * min(wind, 6.);
  float chop = sin(at.x * 13.7 + at.y * 6.1 - uTime * 3.4) + .8 * sin(at.x * -9.1 + at.y * 11.3 - uTime * 2.6);
  return .016 * rough * chop + size * (sin(at.x * 5.1 + at.y * 2.3 + uTime * 1.1)
    + .7 * sin(at.x * -3.3 + at.y * 5.7 + uTime * .83)
    + .6 * sin(at.x * 8.7 - at.y * 1.9 - uTime * 1.6));
}
float surfaceY(float x, float z) { return levelAt(waterAt(x), z) + rippleAt(vec2(x, z)); }

float surfaceC(float x, float z) {
  float equator = airAt(x).r;
  return mix(equator, max(equator, 28.), smoothstep(5., 13., -z / ${f(-latToZ(1))}));
}
vec3 temperatureColour(float celsius) {
  float share = (celsius - ${f(COLDEST_C)}) / ${f(WARMEST_C - COLDEST_C)};
  return texture2D(uPalette, vec2(clamp(share, .004, .996), .5)).rgb;
}
`;

export const SCREEN_GLSL = /* glsl */ `
float pixelAt(vec3 world) { return uPixel * distance(cameraPosition, world); }
`;

export const ARROW_GLSL = /* glsl */ `
float arrowAt(vec2 at, float headFrom) {
  float head = (1. - at.x) / (1. - headFrom);
  float wide = at.x < headFrom ? .3 * smoothstep(0., .5, at.x) + .04 : head;
  float soft = max(fwidth(at.y), .02);
  return 1. - smoothstep(wide - soft, wide + soft, abs(at.y));
}
`;

export const NOISE_GLSL = /* glsl */ `
float grainAt(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float hash31(vec3 p) {
  p = fract(p * .1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float noise2(vec2 p) {
  vec2 i = floor(p), t = fract(p);
  t = t * t * (3. - 2. * t);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), t.x),
    mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), t.x), t.y);
}
float noise3(vec3 p) {
  vec3 i = floor(p), t = fract(p);
  t = t * t * (3. - 2. * t);
  vec4 near = vec4(hash31(i), hash31(i + vec3(1, 0, 0)), hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)));
  vec4 far = vec4(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1)));
  vec4 slice = mix(near, far, t.z);
  vec2 row = mix(slice.xz, slice.yw, t.x);
  return mix(row.x, row.y, t.y);
}
`;

const CUBIC_HALF = 0.5;

function cubic(before: number, from: number, to: number, after: number, share: number): number {
  const slopeFrom = (to - before) * CUBIC_HALF;
  const slopeTo = (after - from) * CUBIC_HALF;
  const square = share * share;
  const cube = square * share;
  return (
    (2 * cube - 3 * square + 1) * from +
    (cube - 2 * square + share) * slopeFrom +
    (3 * square - 2 * cube) * to +
    (cube - square) * slopeTo
  );
}

function smoothly(values: Float32Array, step: number): number {
  const place = step / STEPS_PER_SAMPLE;
  const index = Math.min(Math.floor(place), SAMPLE_COUNT - 2);
  const at = (offset: number) => values[clamp(index + offset, 0, SAMPLE_COUNT - 1)];
  return cubic(at(-1), at(0), at(1), at(2), place - index);
}

export class OceanFields {
  readonly uniforms: {
    uFields: { value: DataTexture };
    uPalette: { value: Texture };
    uTime: { value: number };
    uTemperature: { value: number };
    uRelief: { value: number };
    uFade: { value: number };
    uPixel: { value: number };
    uStorms: { value: Vector4[] };
    uBurst: { value: Vector2 };
    uCoastRain: { value: number };
  };
  private readonly size = new Vector2();
  private readonly pixels = new Uint16Array(WIDTH * ROWS * CHANNELS);

  measure(renderer: WebGLRenderer, camera: Camera): void {
    const { height } = renderer.getDrawingBufferSize(this.size);
    this.uniforms.uPixel.value = 2 / (camera.projectionMatrix.elements[5] * height);
  }

  constructor(tracker: ResourceTracker) {
    const texture = new DataTexture(this.pixels, WIDTH, ROWS, RGBAFormat, HalfFloatType);
    texture.minFilter = LinearFilter;
    texture.magFilter = LinearFilter;
    this.uniforms = {
      uFields: { value: tracker.track(texture) },
      uPalette: { value: tracker.track(paletteTexture()) },
      uTime: { value: 0 },
      uTemperature: { value: 1 },
      uRelief: { value: 1 },
      uFade: { value: 1 },
      uPixel: { value: 0 },
      uStorms: { value: Array.from({ length: TOWERS }, () => new Vector4()) },
      uBurst: { value: new Vector2() },
      uCoastRain: { value: 0 },
    };
  }

  write({ depthM, kelvinM, rossbyM, levelCm, surfaceC, windMs, coastRain }: DrawnOcean): void {
    this.uniforms.uCoastRain.value = coastRain;
    const rows = [
      [depthM, kelvinM, rossbyM, levelCm],
      [surfaceC, windMs],
    ];
    rows.forEach((channels, row) =>
      channels.forEach((values, channel) => {
        for (let step = 0; step < WIDTH; step += 1) {
          const at = (row * WIDTH + step) * CHANNELS + channel;
          this.pixels[at] = DataUtils.toHalfFloat(smoothly(values, step));
        }
      }),
    );
    this.uniforms.uFields.value.needsUpdate = true;
  }
}
