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
  readonly flash: number;
  readonly follow: number;
  readonly blending: Blending;
}

const SNOW_LAYERS: readonly Layer[] = [
  {
    count: 2600,
    boxM: 7,
    sizeM: 0.02,
    gain: 1,
    tint: '#d8e8ff',
    flash: 0,
    follow: 1,
    blending: NormalBlending,
  },
  {
    count: 3200,
    boxM: 22,
    sizeM: 0.045,
    gain: 0.85,
    tint: '#cfe0ff',
    flash: 0,
    follow: 1,
    blending: NormalBlending,
  },
  {
    count: 2600,
    boxM: 60,
    sizeM: 0.11,
    gain: 0.6,
    tint: '#c4d8ff',
    flash: 0,
    follow: 1,
    blending: NormalBlending,
  },
];

const SPARKS: Layer = {
  count: 160,
  boxM: 90,
  sizeM: 0.4,
  gain: 1,
  tint: '#5fd8ff',
  flash: 1,
  follow: 0.3,
  blending: AdditiveBlending,
};

const SINK_MPS = 0.03;
const SEED_CHANNELS = 4;
const PARTICLE_ORDER = 5;
const DEFAULT_FOCUS_AHEAD_M = 14;

const VERTEX = /* glsl */ `
${WATER_LIGHT_GLSL}
attribute vec4 aSeed;
uniform float uBox;
uniform float uSize;
uniform float uGain;
uniform float uFlash;
uniform float uGlow;
uniform float uPixelScale;
uniform vec3 uDrift;
uniform vec3 uFocus;
varying float vAlpha;

const float FOCUS_REACH = 9.0;
const float EDGE_FADE = 0.7;
const float SMALLEST_PX = 1.4;
const float AHEAD_SHARE = 0.42;

float flashAt(float seed, float rate) {
  float pulse = sin((uSeaTime * (0.08 + 0.12 * rate) + seed) * 6.28318);
  return pow(max(pulse, 0.0), 14.0);
}

void main() {
  vec3 base = aSeed.xyz * uBox + uDrift;
  vec3 centre = cameraPosition + cameraForward() * uBox * AHEAD_SHARE;
  vec3 p = mod(base - centre, uBox) - 0.5 * uBox + centre;
  p.x += sin(uSeaTime * (0.3 + aSeed.w) + aSeed.w * 6.28) * 0.08 * (1.0 - uFlash);
  vec4 view = viewMatrix * vec4(p, 1.0);
  float reach = max(-view.z, 0.1);
  float pixels = uSize * uPixelScale / reach;
  gl_PointSize = max(pixels, SMALLEST_PX);
  float lamp;
  lampLight(p, normalize(cameraPosition - p), lamp);
  float focus = 1.0 / (1.0 + pow(length(p - uFocus) / FOCUS_REACH, 2.0));
  float lit = uAmbient * 0.6 + length(uLampColor) * (lamp + focus * 0.8);
  vec3 offset = abs(p - centre) / (0.5 * uBox);
  float edge = 1.0 - smoothstep(EDGE_FADE, 1.0, max(offset.x, max(offset.y, offset.z)));
  float wet = step(p.y, seaSwell(p.xz).x - 0.05);
  float shine = mix(lit * uGlow, flashAt(aSeed.w * 7.0, aSeed.x) * uGlow * (0.4 + 0.6 * aSeed.y), uFlash);
  float fog = exp(-reach * uExtinction * mix(1.0, 0.35, uFlash));
  vAlpha = clamp(shine * uGain * edge * wet * fog * min(pixels / SMALLEST_PX, 1.0), 0.0, 1.0);
  gl_Position = projectionMatrix * view;
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uTint;
varying float vAlpha;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  float alpha = vAlpha * (1.0 - smoothstep(0.15, 1.0, r));
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(uTint, alpha);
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
  private readonly focus = new Vector3();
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
            uDrift: { value: this.drifts[k] },
            uFocus: { value: this.focus },
            uTint: { value: new Color(layer.tint) },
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
      const drift = this.drifts[k].addScaledVector(flow, -seconds * layer.follow);
      drift.y -= SINK_MPS * seconds * layer.follow;
      drift.set(wrap(drift.x, layer.boxM), wrap(drift.y, layer.boxM), wrap(drift.z, layer.boxM));
      this.materials[k].uniforms.uGlow.value = layer.flash ? mood.sparks : mood.snow;
    });
  }

  private measure(renderer: WebGLRenderer): void {
    const scale = renderer.getDrawingBufferSize(this.buffer).y / 2;
    this.materials.forEach((material) => {
      material.uniforms.uPixelScale.value = scale;
    });
  }
}
