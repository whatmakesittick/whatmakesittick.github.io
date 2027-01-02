import {
  Color,
  CustomBlending,
  DoubleSide,
  Group,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
} from 'three';
import type { BufferGeometry } from 'three';
import { FULL_TURN, clamp, smoothstep } from '@core/math';
import { PLASMA } from '../constants';
import {
  inboardEdge,
  innerSurface,
  legs,
  outboardEdge,
  plasmaEdge,
} from '../geometry/plasmaOutline';
import { offset, sampled } from '../geometry/profile';
import type { Point } from '../geometry/profile';
import { revolve } from '../geometry/revolve';
import { merged } from './kit';
import type { PlasmaLight } from './plasmaLight';
import { tileWall } from './vessel';

export interface PlasmaState {
  readonly startUp: number;
  readonly bands: number;
  readonly clearness: number;
  readonly haze: number;
  readonly edge: number;
  readonly drift: number;
  readonly collapse: number;
  readonly size: number;
  readonly lean: number;
  readonly legs: number;
  readonly mask: number;
}

export interface Plasma {
  readonly group: Group;
  set(state: PlasmaState): void;
  setTime(seconds: number): void;
  setParted(distance: number, amount: number): void;
  dispose(): void;
}

const STEPS = 15;
const LEG_STEPS = 12;
const SEGMENTS = 96;
const INNER_EDGE = 0.014;
const FILL_INSET = 0.02;
const FILL_SHARES = [0.94, 0.6] as const;
const VISIBLE = 0.004;
export const LEGS_LOST_AT = 0.16;
const COLUMN_SHADE = { from: 0.55, to: 1, taken: 0.72 } as const;
const LEAN = { edge: 0.06, squeeze: 0.8 } as const;

const VERTEX = /* glsl */ `
uniform float uDrift, uShrink, uLean;
varying vec3 vSide, vLook, vPlace; varying vec2 vAt; varying float vLevel, vLayer, vRadius;
void main() {
  vec2 ring = normalize(position.xz) * ${PLASMA.major.toFixed(2)};
  vec3 axis = vec3(ring.x, 0.0, ring.y);
  vec3 place = axis + (position - axis) * uShrink + vec3(0.0, uDrift, 0.0);
  float inward = clamp((${PLASMA.outboard.toFixed(2)} - length(place.xz)) / ${(PLASMA.outboard - PLASMA.inboard).toFixed(2)}, 0.0, 1.0);
  place.xz += normalize(ring) * uLean * (${LEAN.edge.toFixed(2)} + ${LEAN.squeeze.toFixed(2)} * inward);
  vPlace = place;
  vec4 view = modelViewMatrix * vec4(place, 1.0);
  vSide = normalMatrix * normal; vLook = -view.xyz;
  vAt = vec2(uv.x, fract(uv.y)); vLayer = floor(uv.y);
  vLevel = position.y; vRadius = length(position.xz);
  gl_Position = projectionMatrix * view;
}`;

const COMMON = /* glsl */ `
uniform float uTime, uParted;
varying vec3 vSide, vLook, vPlace; varying vec2 vAt; varying float vLevel, vLayer, vRadius;
float cell(float x) { return fract(sin(x * 127.1) * 43758.5); }
float wave(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(cell(i), cell(i + 1.0), f); }
float beforeColumn() {
  vec2 ray = normalize(vPlace.xz - cameraPosition.xz);
  float miss = abs(ray.x * vPlace.z - ray.y * vPlace.x);
  return (1.0 - smoothstep(${COLUMN_SHADE.from.toFixed(2)}, ${COLUMN_SHADE.to.toFixed(2)}, miss)) * step(dot(ray, vPlace.xz), 0.0) * uParted;
}
float facing() { return abs(dot(normalize(vSide), normalize(vLook))); }`;

const EDGE = /* glsl */ `
uniform float uEdge, uLegs, uStart;
void main() {
  float c = facing();
  float path = 0.05 / (c + 0.05);
  float high = abs(vLevel);
  float cross = exp(-pow((high - 1.1) * 6.0, 2.0)), knot = exp(-pow((high - 1.1) * mix(26.0, 13.0, uParted), 2.0));
  float outer = smoothstep(1.75, 2.42, vRadius) * (1.0 - smoothstep(0.5, 0.95, high));
  vec3 blue = vec3(0.24, 0.17, 1.0), violet = vec3(0.50, 0.17, 1.0), pale = vec3(1.0, 0.90, 1.0);
  vec3 tone = mix(blue, violet, outer * 0.75 + 0.25 * cross);
  float light = pow(path, 1.25) * 0.95 * (1.0 + 1.1 * cross) + 0.004 + knot * mix(0.3, 0.1, uParted);
  tone = mix(tone, pale, clamp(pow(path, 3.0) * 0.55 + knot * mix(0.9, 0.35, uParted), 0.0, 1.0));
  if (vLayer > 0.5) {
    float along = vAt.y / 0.98;
    float strike = smoothstep(0.45, 0.95, along);
    light = (pow(path, 0.8) * mix(0.5, 0.75, uParted) + mix(0.05, 0.2, uParted) + 0.12 * strike * (1.0 - uParted) + 0.25 * exp(-along * 5.0)) * (1.0 - smoothstep(mix(0.93, 0.25, uParted), 1.0, along)) * uLegs;
    light *= 0.88 + 0.24 * (0.5 + 0.5 * sin(vAt.x * 9.0 + uTime * 0.7));
    tone = mix(mix(violet, pale, 0.45), pale, max(strike, path));
  }
  if (vLayer > 1.5) {
    light = smoothstep(0.0, 0.34, c) * exp(-c * 4.6) * (0.34 + 0.5 * cross) * uParted;
    tone = mix(blue, violet, 0.35 + 0.4 * outer);
  }
  light *= 1.0 + (1.0 - uParted) * (0.35 + 1.1 * wave(vAt.x * 3.0 + vLevel * 1.3 - uTime * 0.55));
  vec3 shown = tone * light * uEdge * 0.8;
  if (vLayer > 1.5) shown += vec3(1.0, 0.07, 0.42) * light * uStart * 1.5;
  gl_FragColor = vec4(shown, 0.0);
}`;

const FILL = /* glsl */ `
uniform float uStart, uBands, uHaze;
void main() {
  float soft = smoothstep(0.0, mix(0.45, 0.95, uParted), facing());
  float outer = step(0.5, vLayer) * step(vLayer, 1.5);
  if (vLayer < 0.5) soft *= 1.0 - uParted;
  float drift = 0.8 + 0.4 * wave(sin(vAt.x) * 2.0 + vLevel * 1.7 - uTime * 0.5);
  float inlet = exp(-pow((mod(vAt.x - 0.9, ${FULL_TURN.toFixed(5)}) - 3.1416) * 1.3, 2.0));
  vec3 light = vec3(0.86, 0.07, 0.47) * uStart * soft * drift * (0.105 + 0.12 * inlet) * (1.0 + 0.9 * uParted);
  float high = abs(vLevel + 0.05 * sin(vAt.x * 2.0 + uTime));
  float lane = exp(-pow((high - 0.70) * 7.0, 2.0)) + 0.55 * exp(-pow((high - 1.0) * 11.0, 2.0));
  float slant = vLevel * 26.0 + 2.6 * sin(vAt.x + 0.6) + 1.2 * sin(vAt.x * 2.0);
  float strand = pow(wave(slant + uTime * 2.2), 3.0) * 1.8 + pow(wave(slant * 2.7 - uTime * 3.1 + 4.0), 4.0);
  float race = 0.3 + 1.2 * pow(0.5 + 0.5 * sin(vAt.x * 2.0 - uTime * mix(3.6, 1.6, uParted) + sin(vAt.x * 3.0 + uTime * 0.7)), 2.0);
  float band = outer * uBands * (lane * (0.22 + strand) * race + 0.05);
  light += mix(vec3(0.50, 0.26, 1.0), vec3(1.0, 0.90, 1.0), clamp(band * 0.9, 0.0, 1.0)) * band * 0.62;
  light += vec3(0.32, 0.12, 0.74) * uBands * soft * 0.10;
  light *= 1.0 - ${COLUMN_SHADE.taken.toFixed(2)} * beforeColumn();
  light += vec3(0.72, 0.66, 0.90) * uHaze * soft * mix(0.045, 0.014, uParted);
  gl_FragColor = vec4(light, 0.0);
}`;

function tagged(geometry: BufferGeometry, tag: number): BufferGeometry {
  const uv = geometry.getAttribute('uv');
  const longest = uv.getY(uv.count - 1);
  for (let index = 0; index < uv.count; index += 1) {
    uv.setY(index, tag + (uv.getY(index) / longest) * 0.98);
  }
  return geometry;
}

const ring = (profile: readonly Point[], tag: number) =>
  tagged(revolve(profile, { from: 0, to: FULL_TURN, segments: SEGMENTS }), tag);

const HALO = 0.085;

function haloGeometry(): BufferGeometry[] {
  return [
    ring(
      offset(outboardEdge(STEPS), () => HALO),
      2,
    ),
    ring(
      offset(inboardEdge(STEPS), () => -HALO),
      2,
    ),
  ];
}

function edgeGeometry(lean: boolean): BufferGeometry {
  const sides = [outboardEdge(STEPS), inboardEdge(STEPS)];
  const inner = [
    offset(outboardEdge(STEPS), () => -INNER_EDGE),
    offset(inboardEdge(STEPS), () => INNER_EDGE),
  ];
  return merged([
    ...[...sides, ...(lean ? [] : inner)].map((profile) => ring(profile, 0)),
    ...Object.values(legs(LEG_STEPS)).map((leg) => ring(leg, 1)),
    ...haloGeometry(),
  ]);
}

function fillGeometry(): BufferGeometry {
  const chamber = offset(tileWall, () => FILL_INSET);
  const [r, top] = chamber.at(-1) ?? [0, 1];
  const belly = sampled(10, (t): Point => {
    const share = 1 - 2 * t;
    return [r + (2.41 - r) * Math.sqrt(1 - share * share), share * top];
  });
  const edge = plasmaEdge(12);
  return merged([
    ring([...chamber, ...belly.slice(1)], 0),
    ...FILL_SHARES.map((share, index) => ring(innerSurface(edge, share), index + 1)),
  ]);
}

const TONE = {
  magenta: new Color(0.8, 0.05, 0.36),
  violet: new Color(0.56, 0.4, 1),
  flash: new Color(1, 0.86, 0.95),
};

export function buildPlasma(light: PlasmaLight, lean = false): Plasma {
  const group = new Group();
  const scratch = new Color();
  const uniforms = {
    uTime: { value: 0 },
    uParted: { value: 0 },
    uDrift: { value: 0 },
    uShrink: { value: 1 },
    uLean: { value: 0 },
    uEdge: { value: 0 },
    uLegs: { value: 1 },
    uStart: { value: 0 },
    uBands: { value: 0 },
    uHaze: { value: 0 },
  };
  const layer = (geometry: BufferGeometry, body: string, order: number) => {
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: `${COMMON}\n${body}`,
      uniforms,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      forceSinglePass: true,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    });
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };
  const fill = layer(fillGeometry(), FILL, 2);
  const edge = layer(edgeGeometry(lean), EDGE, 3);
  return {
    group,
    set(state) {
      const fading = (1 - smoothstep(state.collapse, 0.35, 1)) * state.mask;
      const burst = Math.sin(Math.PI * clamp(state.collapse / 0.6, 0, 1)) ** 2 * state.mask;
      const drift = Math.abs(state.drift);
      const legsLeft = (1 - smoothstep(drift, 0, LEGS_LOST_AT)) * state.legs;
      const cold = (1 - state.clearness) * fading;
      uniforms.uDrift.value = state.drift;
      uniforms.uShrink.value = state.size * (1 - 0.55 * smoothstep(state.collapse) - drift * 0.5);
      uniforms.uLean.value = state.lean;
      uniforms.uStart.value = state.startUp * cold + burst * 0.08;
      uniforms.uBands.value = state.bands * cold + burst * 0.3;
      uniforms.uHaze.value = state.haze * fading;
      uniforms.uEdge.value = state.edge * fading * (1 + burst * 0.5);
      uniforms.uLegs.value = legsLeft;
      fill.visible = uniforms.uStart.value + uniforms.uBands.value + uniforms.uHaze.value > VISIBLE;
      edge.visible =
        uniforms.uEdge.value + uniforms.uStart.value * uniforms.uParted.value > VISIBLE;
      const glow = light.glow.value.setRGB(0, 0, 0);
      const spill = light.spill.value.setRGB(0, 0, 0);
      const tint = (tone: Color, amount: number, thrown: number) => {
        glow.add(scratch.copy(tone).multiplyScalar(amount));
        spill.add(scratch.copy(tone).multiplyScalar(thrown));
      };
      tint(TONE.magenta, state.startUp * cold * 0.07, state.startUp * cold * 3.2);
      tint(
        TONE.violet,
        state.bands * cold * 0.055 + uniforms.uEdge.value * 0.032,
        state.bands * cold * 2.6 + uniforms.uEdge.value * 2.3,
      );
      tint(TONE.flash, burst * 0.13, burst * 1.2);
      light.legs.value = uniforms.uEdge.value * legsLeft;
    },
    setTime(seconds) {
      uniforms.uTime.value = seconds;
      light.time.value = seconds;
    },
    setParted(distance, amount) {
      light.parted.value.set(distance, amount);
      uniforms.uParted.value = amount;
    },
    dispose() {
      [fill, edge].forEach(({ geometry, material }) => {
        geometry.dispose();
        material.dispose();
      });
    },
  };
}
