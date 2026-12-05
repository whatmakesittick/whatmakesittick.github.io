import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  NormalBlending,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import type { Blending, WebGLRenderer } from 'three';
import { clamp } from '@core/math';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { registered } from '../context';
import type { PartContext } from '../context';
import type { SeaMood } from './mood';
import { WATER_LIGHT_GLSL } from './waterLight';
import type { WaterLight } from './waterLight';

interface Layer {
  readonly count: number;
  readonly boxM: number;
  readonly sizeM: number;
  readonly gain: number;
  readonly tint: string;
  readonly warm: string;
  readonly flash: number;
  readonly follow: number;
  readonly onFocus: number;
  readonly blending: Blending;
}

const SNOW_TINT = { cool: '#b9c7d2', warm: '#d6ccba' } as const;

const SNOW_LAYERS: readonly Layer[] = [
  { boxM: 5, count: 1500, sizeM: 0.01, gain: 0.5, onFocus: 0 },
  { boxM: 16, count: 3800, sizeM: 0.045, gain: 0.8, onFocus: 0 },
  { boxM: 26, count: 6400, sizeM: 0.085, gain: 1.1, onFocus: 1 },
].map((layer) => ({
  ...layer,
  tint: SNOW_TINT.cool,
  warm: SNOW_TINT.warm,
  flash: 0,
  follow: 1,
  blending: NormalBlending,
}));

const SPARKS: Layer = {
  count: 120,
  boxM: 70,
  sizeM: 1.1,
  gain: 1,
  tint: '#38e0c4',
  warm: '#4fd2e6',
  flash: 1,
  follow: 0.3,
  onFocus: 0,
  blending: AdditiveBlending,
};

const SINK_MPS = 0.03;
const SEED_CHANNELS = 4;
const PARTICLE_ORDER = 5;
const DEFAULT_FOCUS_AHEAD_M = 14;
const DEEPEST_SNOW = 0.85;
const FEWEST_FLAKES = 0.4;

const VERTEX = /* glsl */ `
${WATER_LIGHT_GLSL}
attribute vec4 aSeed;
uniform float uBox;
uniform float uSize;
uniform float uGain;
uniform float uFlash;
uniform float uGlow;
uniform float uPixelScale;
uniform float uOnFocus;
uniform vec3 uDrift;
uniform vec3 uVelocity;
uniform vec3 uFocus;
uniform vec3 uTint;
uniform vec3 uWarm;
varying float vAlpha;
varying vec2 vLook;
varying vec2 vTurn;
varying vec2 vStreak;
varying vec3 vColor;

const float FOCUS_REACH = 8.0;
const float CAMERA_REACH = 3.5;
const float CAMERA_GLOW = 0.5;
const float AMBIENT_GLOW = 0.1;
const float EDGE_FADE = 0.7;
const float SMALLEST_PX = 1.2;
const float AHEAD_SHARE = 0.42;
const float STREAK_S = 0.02;
const float STREAK_HEADS = 2.0;
const float NEAR_BLUR_M = 4.0;
const float SURFACE_REACH_M = -0.6;
const float SIZE_SPREAD = 2.8;

float falloff(float distance, float reach) {
  float share = distance / reach;
  return 1.0 / (1.0 + share * share * share);
}

float pulseAt(float seed) {
  float wave = 0.5 + 0.5 * sin((uSeaTime * (0.1 + 0.12 * fract(seed * 3.7)) + seed) * 6.28318);
  return wave * wave * wave;
}

void main() {
  vec3 base = aSeed.xyz * uBox + uDrift;
  vec3 centre = mix(cameraPosition + cameraForward() * uBox * AHEAD_SHARE, uFocus, uOnFocus);
  vec3 p = mod(base - centre, uBox) - 0.5 * uBox + centre;
  vec4 view = viewMatrix * vec4(p, 1.0);
  float reach = max(-view.z, 0.1);
  float size = uSize * mix(0.3, SIZE_SPREAD, aSeed.w * aSeed.w);
  float pixels = max(size * uPixelScale / reach, SMALLEST_PX);
  vec2 streak = (mat3(viewMatrix) * uVelocity).xy * STREAK_S * projectionMatrix[1][1] * uPixelScale / reach;
  float streakPx = min(length(streak), pixels * STREAK_HEADS) * (1.0 - uFlash);
  float sprite = pixels + streakPx;
  gl_PointSize = sprite;
  vStreak = normalize(vec2(streak.x, -streak.y) + 1e-5) * streakPx / sprite;
  float near = smoothstep(0.3, NEAR_BLUR_M, reach);
  vLook = vec2(aSeed.w, mix(1.0, 0.6, near));
  vTurn = vec2(cos(aSeed.w * 37.0), sin(aSeed.w * 37.0));
  vColor = mix(uTint, uWarm, aSeed.y);
  float lit = falloff(length(p - uFocus), FOCUS_REACH) + falloff(reach, CAMERA_REACH) * CAMERA_GLOW + AMBIENT_GLOW;
  float shine = mix(lit * mix(0.15, 1.0, near * near), pulseAt(aSeed.w * 7.0) * (0.4 + 0.6 * aSeed.y), uFlash) * uGlow;
  vec3 offset = abs(p - centre) / (0.5 * uBox);
  float edge = 1.0 - smoothstep(EDGE_FADE, 1.0, max(offset.x, max(offset.y, offset.z)));
  float wet = p.y < SURFACE_REACH_M ? 1.0 : step(p.y, seaSwell(p.xz).x - 0.05);
  float fog = exp(-reach * uExtinction * mix(1.0, 0.35, uFlash));
  float tiny = min(size * uPixelScale / reach / SMALLEST_PX, 1.0);
  vAlpha = clamp(shine * uGain * edge * wet * fog * tiny * pixels / sprite, 0.0, 1.0);
  gl_Position = projectionMatrix * view;
}
`;

const FRAGMENT = /* glsl */ `
uniform float uFlash;
varying float vAlpha;
varying vec2 vLook;
varying vec2 vTurn;
varying vec2 vStreak;
varying vec3 vColor;

const float FLAKE_RADIUS = 0.78;

void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float head = max(1.0 - length(vStreak), 0.05);
  float along = clamp(dot(c, vStreak) / max(dot(vStreak, vStreak), 1e-5), -1.0, 1.0);
  vec2 q = (c - vStreak * along) / head;
  float size = length(q);
  vec2 d = q / max(size, 1e-4);
  vec2 turned = vec2(d.x * vTurn.x - d.y * vTurn.y, d.x * vTurn.y + d.y * vTurn.x);
  float lobes = 1.0 + 0.13 * (3.0 * turned.y - 4.0 * turned.y * turned.y * turned.y) + 0.07 * (turned.x * turned.x - turned.y * turned.y);
  float r = size / (FLAKE_RADIUS * mix(lobes, 1.0, uFlash));
  float flake = (1.0 - smoothstep(1.0 - vLook.y, 1.0, r)) * (0.55 + 0.45 * (1.0 - r));
  float glow = exp(-r * r * 5.0) * 0.7 + exp(-r * r * 40.0) * 0.5;
  float alpha = vAlpha * mix(flake, glow, uFlash);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(vColor, alpha);
  #include <colorspace_fragment>
}
`;

function wrap(value: number, size: number): number {
  return ((value % size) + size) % size;
}

function seededGeometry(count: number): BufferGeometry {
  const geometry = new BufferGeometry();
  const seeds = Float32Array.from({ length: count * SEED_CHANNELS }, () => Math.random());
  geometry.setAttribute('aSeed', new BufferAttribute(seeds, SEED_CHANNELS));
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
  return geometry;
}

export class MarineSnow {
  readonly objects: Points[];
  private readonly materials: ShaderMaterial[];
  private readonly layers: readonly Layer[] = [...SNOW_LAYERS, SPARKS];
  private readonly drifts = this.layers.map(() => new Vector3());
  private readonly velocities = this.layers.map(() => new Vector3());
  readonly focus = new Vector3();
  private readonly buffer = new Vector2();
  private focused = false;

  constructor(context: PartContext, light: WaterLight) {
    const layers = this.layers;
    this.materials = layers.map((layer, k) =>
      registered(
        context,
        UNDIMMED_GROUP,
        new ShaderMaterial({
          uniforms: {
            ...light.uniforms,
            uBox: { value: layer.boxM },
            uSize: { value: layer.sizeM },
            uGain: { value: layer.gain },
            uFlash: { value: layer.flash },
            uGlow: { value: 0 },
            uPixelScale: { value: 1 },
            uOnFocus: { value: layer.onFocus },
            uDrift: { value: this.drifts[k] },
            uVelocity: { value: this.velocities[k] },
            uFocus: { value: this.focus },
            uTint: { value: new Color(layer.tint) },
            uWarm: { value: new Color(layer.warm) },
          },
          vertexShader: VERTEX,
          fragmentShader: FRAGMENT,
          transparent: true,
          depthWrite: false,
          blending: layer.blending,
        }),
      ),
    );
    this.objects = layers.map((layer, k) => {
      const points = new Points(
        context.tracker.track(seededGeometry(layer.count)),
        this.materials[k],
      );
      points.frustumCulled = false;
      points.renderOrder = PARTICLE_ORDER;
      points.onBeforeRender = (renderer: WebGLRenderer) => this.measure(renderer);
      return points;
    });
  }

  setFocus(point: Vector3): void {
    this.focus.copy(point);
    this.focused = true;
  }

  aimFocus(eye: Vector3, forward: Vector3): void {
    if (!this.focused) this.focus.copy(eye).addScaledVector(forward, DEFAULT_FOCUS_AHEAD_M);
  }

  update(seconds: number, flow: Vector3, mood: SeaMood): void {
    this.layers.forEach((layer, k) => {
      const velocity = this.velocities[k].copy(flow).multiplyScalar(-layer.follow);
      velocity.y -= SINK_MPS * layer.follow;
      const drift = this.drifts[k].addScaledVector(velocity, seconds);
      drift.set(wrap(drift.x, layer.boxM), wrap(drift.y, layer.boxM), wrap(drift.z, layer.boxM));
      this.materials[k].uniforms.uGlow.value = layer.flash ? mood.sparks : mood.snow;
      const share = layer.flash ? 1 : clamp(mood.snow / DEEPEST_SNOW, FEWEST_FLAKES, 1);
      this.objects[k].geometry.setDrawRange(0, Math.round(layer.count * share));
    });
  }

  private measure(renderer: WebGLRenderer): void {
    const scale = renderer.getDrawingBufferSize(this.buffer).y / 2;
    this.materials.forEach((material) => {
      material.uniforms.uPixelScale.value = scale;
    });
  }
}
