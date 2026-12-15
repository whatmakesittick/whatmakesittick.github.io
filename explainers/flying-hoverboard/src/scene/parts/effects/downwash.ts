import { BufferAttribute, Color, Object3D } from 'three';
import type { Points, PointsMaterial } from 'three';
import { FULL_TURN, clamp, lerp, smoothstep } from '@core/math';
import { PointCloud, createPointMaterial } from '@core/scene/pointCloud';
import type { FlightReading } from '../../../ids';
import { CRUISE_MS } from '../../../model/constants';
import { WATER_Y } from '../../../model/layout';
import type { BuildContext } from '../context';
import {
  DOWNWASH,
  KIND_SPECS,
  PARTICLE_KINDS,
  POINT_SIZE_PER_METRE,
  RENDER_ORDER,
  SURFACE_RATES,
} from './constants';
import type { EffectsLook, ParticleKind } from './constants';
import { deadParticle, emitParticle, isAlive, stepParticle } from './particles';
import type { Emitter, Particle } from './particles';
import { seededRandom } from './random';

const SCALE_ATTRIBUTE = 'aScale';
const STREAK_ATTRIBUTE = 'aStreak';
const SIZE_LINE = 'gl_PointSize = size;';
const DEPTH_INCLUDE = '#include <logdepthbuf_vertex>';
const PROJECT_INCLUDE = '#include <project_vertex>';
const MAP_INCLUDE = '#include <map_particle_fragment>';
const OPACITY_LINE = 'uniform float opacity;';
const XYZ = 3;

const VERTEX_HEADER = /* glsl */ `uniform float size;
attribute float aScale;
attribute vec3 aStreak;
varying vec3 vStreak;`;

const LIFT_TOWARD_EYE = /* glsl */ `${PROJECT_INCLUDE}
mvPosition.xyz *= 1.0 - min(0.5 * aScale / length(mvPosition.xyz), 0.5);
gl_Position = projectionMatrix * mvPosition;`;

const STRETCH = /* glsl */ `vec2 streak = (modelViewMatrix * vec4(aStreak, 0.0)).xy * gl_PointSize / max(aScale, 1e-4);
float reach = length(streak);
vStreak = vec3(reach > 0.0 ? streak / reach : vec2(1.0, 0.0), gl_PointSize / max(gl_PointSize, reach));
gl_PointSize = min(max(gl_PointSize, reach), scale * ${DOWNWASH.maxPointShare.toFixed(2)});
${DEPTH_INCLUDE}`;

const STREAK_FRAGMENT = /* glsl */ `vec2 offset = vec2(gl_PointCoord.x - 0.5, 0.5 - gl_PointCoord.y);
vec2 local = vec2(dot(offset, vStreak.xy), dot(offset, vec2(-vStreak.y, vStreak.x)) / vStreak.z);
diffuseColor *= texture2D(map, clamp(local + 0.5, 0.0, 1.0));
diffuseColor.a *= mix(1.0, local.x + 0.6, 1.0 - vStreak.z);`;

const CACHE_KEY = 'hoverboardDownwash';
const MIN_WAKE_SPEED = 1;

interface KindRange {
  kind: ParticleKind;
  start: number;
  end: number;
  cursor: number;
  carry: number;
}

export function surfaceY(flight: Pick<FlightReading, 'surface'>): number {
  return flight.surface === 'water' ? WATER_Y : 0;
}

function downwashMaterial(context: BuildContext): PointsMaterial {
  const material = createPointMaterial(context.textures.dot, POINT_SIZE_PER_METRE);
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('uniform float size;', VERTEX_HEADER)
      .replace(PROJECT_INCLUDE, LIFT_TOWARD_EYE)
      .replace(SIZE_LINE, `gl_PointSize = size * ${SCALE_ATTRIBUTE};`)
      .replace(DEPTH_INCLUDE, STRETCH);
    shader.fragmentShader = shader.fragmentShader
      .replace(OPACITY_LINE, `${OPACITY_LINE}\nvarying vec3 vStreak;`)
      .replace(MAP_INCLUDE, STREAK_FRAGMENT);
  };
  material.customProgramCacheKey = () => CACHE_KEY;
  context.materials.register('wake', material);
  return context.tracker.track(material);
}

function kindRanges(): KindRange[] {
  let start = 0;
  return PARTICLE_KINDS.map((kind) => {
    const range = { kind, start, end: start + KIND_SPECS[kind].count, cursor: start, carry: 0 };
    start = range.end;
    return range;
  });
}

export class Downwash {
  readonly points: Points;
  readonly anchor = new Object3D();
  private readonly cloud: PointCloud;
  private readonly scales: Float32Array;
  private readonly scaleAttribute: BufferAttribute;
  private readonly streaks: Float32Array;
  private readonly streakAttribute: BufferAttribute;
  private readonly ranges = kindRanges();
  private readonly particles: Particle[];
  private readonly random = seededRandom(DOWNWASH.seed);
  private readonly tones: Readonly<Record<ParticleKind, Color>>;
  private readonly rim: Color;
  private readonly look: EffectsLook;
  private readonly tone = new Color();
  private readonly emitter: Emitter = {
    centreX: 0,
    centreZ: 0,
    radiusX: DOWNWASH.ring.x,
    radiusZ: DOWNWASH.ring.z,
    surfaceY: 0,
    strength: 0,
    lean: 0,
    backBias: 0,
  };
  private rates: Partial<Record<ParticleKind, number>> = {};
  private frameSpeed = 0;
  private rimGlow = 0;
  private spot: readonly [number, number] | null = null;

  get centre(): readonly [number, number] {
    const [x, z] = this.spot ?? [0, 0];
    return [x + this.emitter.centreX, z + this.emitter.centreZ];
  }

  constructor(context: BuildContext, look: EffectsLook, rim: string) {
    const count = this.ranges[this.ranges.length - 1].end;
    this.particles = Array.from({ length: count }, deadParticle);
    this.cloud = context.tracker.track(
      new PointCloud(count, downwashMaterial(context), RENDER_ORDER.particles),
    );
    this.scales = new Float32Array(count);
    this.scaleAttribute = new BufferAttribute(this.scales, 1);
    this.streaks = new Float32Array(count * XYZ);
    this.streakAttribute = new BufferAttribute(this.streaks, XYZ);
    this.cloud.points.geometry.setAttribute(SCALE_ATTRIBUTE, this.scaleAttribute);
    this.cloud.points.geometry.setAttribute(STREAK_ATTRIBUTE, this.streakAttribute);
    this.points = this.cloud.points;
    this.points.visible = false;
    this.points.add(this.anchor);
    this.tones = Object.fromEntries(
      PARTICLE_KINDS.map((kind) => [kind, new Color(look[kind])]),
    ) as Record<ParticleKind, Color>;
    this.rim = new Color(rim);
    this.look = look;
  }

  setState(flight: FlightReading, rimGlow: number): void {
    const [x, , z] = flight.position;
    const jumped = !this.spot || Math.hypot(x - this.spot[0], z - this.spot[1]) > DOWNWASH.jumpM;
    this.spot = [x, z];
    this.points.position.set(x, 0, z);
    this.rimGlow = rimGlow;
    this.configure(flight);
    if (!jumped) return;
    this.prewarm();
    this.layout();
  }

  update(deltaSeconds: number): boolean {
    const step = Math.min(deltaSeconds, DOWNWASH.maxStep);
    if (step > 0) this.advance(step);
    return this.layout() || this.emitting();
  }

  private configure(flight: FlightReading): void {
    const { ring } = DOWNWASH;
    const emitter = this.emitter;
    const gap = flight.surfaceGap;
    const grow = ring.grow * Math.min(gap, ring.growCap);
    const lag = flight.speed / Math.max(flight.wakeSpeed, MIN_WAKE_SPEED) + Math.sin(flight.tilt);
    emitter.centreX = -gap * lag;
    emitter.radiusX = ring.x + grow;
    emitter.radiusZ = ring.z + grow;
    emitter.surfaceY = surfaceY(flight);
    emitter.strength = flight.wakeOnSurface;
    emitter.lean = -(
      flight.wakeSpeed * Math.sin(flight.tilt) * DOWNWASH.wakeLean +
      flight.speed * DOWNWASH.sprayLean
    );
    emitter.backBias = DOWNWASH.backBias * clamp(flight.speed / CRUISE_MS, 0, 1);
    this.frameSpeed = flight.speed;
    this.rates = SURFACE_RATES[flight.surface];
    this.anchor.position.set(
      emitter.centreX,
      emitter.surfaceY,
      emitter.radiusZ * DOWNWASH.anchorReach,
    );
  }

  private emitting(): boolean {
    return this.emitter.strength > 0;
  }

  private rateOf(kind: ParticleKind): number {
    const share = this.rates[kind] ?? 0;
    const strength = this.emitter.strength;
    const gate = kind === 'grit' ? smoothstep(strength, ...DOWNWASH.gritFrom) : 1;
    return KIND_SPECS[kind].rate * share * strength * gate;
  }

  private prewarm(): void {
    this.particles.forEach((particle) => (particle.age = particle.life));
    this.ranges.forEach((range) => (range.carry = 0));
    for (let elapsed = 0; elapsed < DOWNWASH.prewarmSeconds; elapsed += DOWNWASH.prewarmStep) {
      this.advance(DOWNWASH.prewarmStep);
    }
  }

  private advance(step: number): void {
    this.ranges.forEach((range) => this.emit(range, step));
    this.ranges.forEach(({ kind, start, end }) => {
      const spec = KIND_SPECS[kind];
      for (let index = start; index < end; index++) {
        const particle = this.particles[index];
        if (isAlive(particle)) stepParticle(particle, spec, step, this.frameSpeed);
      }
    });
  }

  private emit(range: KindRange, step: number): void {
    range.carry += this.rateOf(range.kind) * step;
    const spec = KIND_SPECS[range.kind];
    for (; range.carry >= 1; range.carry--) {
      emitParticle(this.particles[range.cursor], spec, this.emitter, this.random);
      range.cursor = range.cursor + 1 < range.end ? range.cursor + 1 : range.start;
    }
  }

  private layout(): boolean {
    let alive = false;
    this.ranges.forEach(({ kind, start, end }) => {
      for (let index = start; index < end; index++) {
        if (this.place(kind, index)) alive = true;
      }
    });
    this.points.visible = alive;
    this.scaleAttribute.needsUpdate = true;
    this.streakAttribute.needsUpdate = true;
    this.cloud.commit();
    return alive;
  }

  private place(kind: ParticleKind, index: number): boolean {
    const particle = this.particles[index];
    if (!isAlive(particle)) {
      this.scales[index] = 0;
      this.cloud.setColor(index, 0, 0, 0, 0);
      return false;
    }
    const spec = KIND_SPECS[kind];
    const share = particle.age / particle.life;
    const fade = smoothstep(share, 0, DOWNWASH.fadeIn) * (1 - share) ** DOWNWASH.fadePower;
    const alpha = spec.opacity * fade * lerp(1, particle.strength, spec.dim);
    let { x, z } = particle;
    if (kind === 'leaf') {
      const { rate, sway, amplitude } = DOWNWASH.flutter;
      const turn = particle.seed * FULL_TURN;
      x += Math.sin(particle.age * rate + turn) * amplitude;
      z += Math.cos(particle.age * rate * sway + turn) * amplitude;
    }
    this.scales[index] = lerp(spec.size[0], spec.size[1], share) * particle.size;
    const offset = index * XYZ;
    this.streaks[offset] = (particle.vx + spec.wind - this.frameSpeed) * spec.streak;
    this.streaks[offset + 1] = particle.vy * spec.streak;
    this.streaks[offset + 2] = particle.vz * spec.streak;
    this.cloud.setPoint(index, x, particle.y, z);
    const reach = Math.hypot(particle.x, particle.z);
    const tint = this.rimGlow * this.look.rimTint * (1 - smoothstep(reach, ...DOWNWASH.rimReach));
    const tone = this.tone.copy(this.tones[kind]).lerp(this.rim, tint);
    this.cloud.setColor(index, tone.r, tone.g, tone.b, alpha);
    return true;
  }
}
