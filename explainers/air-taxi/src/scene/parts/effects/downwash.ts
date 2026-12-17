import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import type { IUniform, Texture } from 'three';
import { clamp } from '@core/math';
import type { FlightReading } from '../../../ids';
import { CG_ABOVE_WHEELS_M } from '../../../model/scale';
import { owned, WORLD_GROUP } from '../context';
import type { PartContext } from '../context';
import type { EffectSources } from '../types';
import { trackViewport } from './arrows';
import type { ViewportUniform } from './arrows';
import { DOWNWASH, RENDER_ORDER, SOFTWARE_SHARE } from './constants';
import type { EffectsPalette } from './palette';
import { seededRandom } from './ribbons';

const FULL_TURN = Math.PI * 2;
const RESAMPLE_M = 0.25;
const STRENGTH_POWER = 1.5;

const VERTEX = /* glsl */ `
#define SECTORS ${DOWNWASH.sectors}
uniform vec2 uViewport;
uniform vec3 uCentre;
uniform float uClock;
uniform float uLife;
uniform float uStrength;
uniform float uEdge[SECTORS];
uniform vec2 uSun;
uniform vec2 uRadius;
uniform vec2 uSize;
uniform float uCurl;
uniform float uMaxPx;
attribute vec4 aSeed;
varying float vAlpha;
varying float vLit;
varying vec2 vNoise;
void main() {
  float age = fract(uClock / uLife + aSeed.y);
  float grow = 1.0 - pow(1.0 - age, 2.2);
  float angle = aSeed.x + 0.22 * sin(age * 2.6 + aSeed.w * 6.2831853);
  vec2 direction = vec2(cos(angle), sin(angle));
  float reach = mix(uRadius.x, uRadius.y * (0.72 + 0.4 * aSeed.w), grow);
  float sectorAt = mod(floor(angle / 6.2831853 * float(SECTORS) + 0.5), float(SECTORS));
  float edge = uEdge[int(sectorAt)];
  float inside = smoothstep(edge + 0.3, edge - 1.6, reach);
  float curl = uCurl * pow(smoothstep(0.3, 1.0, age), 1.4) * (0.55 + 0.7 * aSeed.z);
  vec3 world = vec3(uCentre.x + direction.x * reach, uCentre.y + 0.3 + curl, uCentre.z + direction.y * reach);
  vec4 view = modelViewMatrix * vec4(world, 1.0);
  float size = mix(uSize.x, uSize.y, grow) * (0.7 + 0.6 * aSeed.z);
  float pixels = size * projectionMatrix[1][1] * uViewport.y * 0.5 / max(-view.z, 0.1);
  gl_PointSize = min(uMaxPx, pixels);
  float fade = smoothstep(0.18, 0.55, age) * pow(1.0 - age, 0.7);
  vAlpha = uStrength * fade * inside * min(1.0, uMaxPx / max(pixels, 1.0) * 1.5);
  gl_PointSize *= step(0.002, vAlpha);
  vLit = max(0.0, dot(direction, uSun)) * 0.7 + 0.3 * smoothstep(0.4, 1.0, age);
  vNoise = aSeed.zw;
  gl_Position = projectionMatrix * view;
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uDust;
uniform vec3 uSunLit;
uniform float uAlpha;
varying float vAlpha;
varying float vLit;
varying vec2 vNoise;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = dot(p, p);
  if (r > 1.0) discard;
  float n = texture2D(uMap, gl_PointCoord * 0.3 + vNoise).r;
  float soft = (1.0 - r) * (1.0 - r);
  float alpha = soft * (0.3 + 0.7 * n) * vAlpha * uAlpha;
  if (alpha < 0.003) discard;
  vec3 color = mix(uDust, uSunLit, 0.1 + 0.45 * vLit) * (0.9 + 0.2 * n);
  gl_FragColor = vec4(color, alpha);
  #include <colorspace_fragment>
}
`;

export function downwashStrength(gap: number, propUp: number, spin: number): number {
  const near = clamp(1 - gap / DOWNWASH.reachM, 0, 1);
  return near ** STRENGTH_POWER * clamp(propUp, 0, 1) * clamp(spin, 0, 1);
}

function seeds(count: number): Float32Array {
  const random = seededRandom(0x7a11);
  const values = new Float32Array(count * 4);
  for (let index = 0; index < count; index += 1) {
    values.set([random() * FULL_TURN, random(), random(), random()], index * 4);
  }
  return values;
}

export class Downwash {
  readonly points: Points;
  private readonly uniforms: Record<string, IUniform>;
  private readonly edges: number[] = Array.from({ length: DOWNWASH.sectors }, () => 0);
  private readonly sampled = new Vector3(Infinity, 0, 0);
  private clock = 0;

  constructor(
    context: PartContext,
    viewport: ViewportUniform,
    noise: Texture,
    count: number,
    software: boolean,
  ) {
    const geometry = context.tracker.track(new BufferGeometry());
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute('aSeed', new BufferAttribute(seeds(count), 4));
    this.uniforms = {
      uViewport: viewport,
      uCentre: { value: new Vector3() },
      uClock: { value: 0 },
      uLife: { value: DOWNWASH.lifeS },
      uStrength: { value: 0 },
      uEdge: { value: this.edges },
      uSun: { value: new Vector2(1, 0) },
      uRadius: { value: new Vector2(DOWNWASH.startRadiusM, DOWNWASH.endRadiusM) },
      uSize: { value: new Vector2(DOWNWASH.sizeM.start, DOWNWASH.sizeM.end) },
      uCurl: { value: DOWNWASH.curlM },
      uMaxPx: { value: DOWNWASH.maxPointPx * (software ? SOFTWARE_SHARE : 1) },
      uMap: { value: noise },
      uDust: { value: new Color() },
      uSunLit: { value: new Color() },
      uAlpha: { value: 1 },
    };
    const material = owned(
      context,
      WORLD_GROUP,
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.points = new Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = RENDER_ORDER.downwash;
    this.points.visible = false;
    trackViewport(this.points, viewport);
  }

  restyle(palette: EffectsPalette, sun: Vector3): void {
    this.uniforms.uDust.value.copy(palette.dust);
    this.uniforms.uSunLit.value.copy(palette.sunLit);
    this.uniforms.uAlpha.value = palette.dustAlpha;
    this.uniforms.uSun.value.set(sun.x, sun.z).normalize();
  }

  update(
    flight: FlightReading,
    sources: EffectSources,
    spin: number,
    deltaSeconds: number,
    playing: boolean,
  ): boolean {
    const x = flight.worldX;
    const surface = sources.surfaceAt(x, 0);
    const ground = sources.groundHeightAt(x, 0);
    const gap = flight.worldY - CG_ABOVE_WHEELS_M - ground;
    const strength = surface === 'water' ? 0 : downwashStrength(gap, flight.forces.propUp, spin);
    this.uniforms.uStrength.value = strength;
    this.points.visible = strength > 0;
    if (!this.points.visible) return false;
    this.uniforms.uCentre.value.set(x, ground, 0);
    this.sampleEdges(sources, x, ground);
    if (playing) {
      this.clock += deltaSeconds;
      this.uniforms.uClock.value = this.clock;
    }
    return playing;
  }

  private sampleEdges(sources: EffectSources, x: number, ground: number): void {
    if (Math.abs(this.sampled.x - x) < RESAMPLE_M && this.sampled.y === ground) return;
    this.sampled.set(x, ground, 0);
    for (let sector = 0; sector < DOWNWASH.sectors; sector += 1) {
      const angle = (sector / DOWNWASH.sectors) * FULL_TURN;
      const dx = Math.cos(angle);
      const dz = Math.sin(angle);
      let edge = DOWNWASH.endRadiusM * 2;
      let previous = 0;
      for (const radius of DOWNWASH.sampleRadiiM) {
        const height = sources.groundHeightAt(x + dx * radius, dz * radius);
        if (Math.abs(height - ground) > DOWNWASH.edgeStepM) {
          edge = (previous + radius) / 2;
          break;
        }
        previous = radius;
      }
      this.edges[sector] = edge;
    }
  }
}
