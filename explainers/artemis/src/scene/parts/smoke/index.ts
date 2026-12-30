import {
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  Vector3,
} from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { AssemblyState } from '../../../ids';
import { LAYERS } from '../../constants';
import { SMOKE_FRAGMENT, SMOKE_VERTEX } from '../../shaders/smokeShader';
import { COVERING, level, shaded, unpicked } from '../context';
import type { PartContext, SceneUnit } from '../context';
import type { Glow } from '../plume';
import { WISP, emittersOf } from './puffs';
import type { Spot } from './puffs';

const MOST = 256;
const VALUES = 4;
const LIGHTS = 2;
const FIRST_EYE = [-160, 30, 280] as const;
const RESORT = 0.06;
const STILL_CLOCK = 2.3;
const DENSITY = { sun: 0.5, wisp: 0.12, fire: 0.34 } as const;
const FIRE_REACH = 40;

export interface Smoke extends SceneUnit {
  readonly mesh: Mesh;
}

type Way = Readonly<{ x: number; y: number; z: number }>;

function shadeOf(spots: readonly Spot[], { x, y, z }: Spot, way: Way, reach: number): number {
  let depth = 0;
  for (const other of spots) {
    const [dx, dy, dz] = [other.x - x, other.y - y, other.z - z];
    const along = dx * way.x + dy * way.y + dz * way.z;
    if (along <= other.size * 0.2 || along > reach) continue;
    const aside = dx * dx + dy * dy + dz * dz - along * along;
    const wide = other.size * other.size;
    if (aside < wide) depth += other.cover * (1 - aside / wide);
  }
  return depth;
}

export function buildSmoke(context: PartContext, glow: Glow): Smoke {
  const { tracker, software, stillness, air } = context;
  const emitters = emittersOf(software);
  const geometry = tracker.track(new InstancedBufferGeometry());
  const quad = new PlaneGeometry(1, 1);
  geometry.setIndex(quad.getIndex());
  geometry.setAttribute('position', quad.getAttribute('position'));
  const listOf = (values: number) =>
    new InstancedBufferAttribute(new Float32Array(MOST * values), values);
  const [place, look, light] = [listOf(VALUES), listOf(VALUES), listOf(LIGHTS)];
  geometry.setAttribute('aPlace', place);
  geometry.setAttribute('aLook', look);
  geometry.setAttribute('aLight', light);
  const uGroundY = level(0);
  const material = shaded(
    context,
    UNDIMMED_GROUP,
    { uGroundY, uFireAt: glow.at },
    { vertexShader: SMOKE_VERTEX, fragmentShader: SMOKE_FRAGMENT, ...COVERING },
  );
  const mesh = unpicked(new Mesh(geometry, material));
  mesh.name = 'smoke';
  mesh.renderOrder = LAYERS.smoke;
  const eye = new Vector3(...FIRST_EYE);
  const seen = new Vector3(...FIRST_EYE);
  let state: AssemblyState | null = null;
  let clock = STILL_CLOCK;
  let spots: Spot[] = [];
  let seeds: number[] = [];

  const fireOn = (spot: Spot): number => {
    if (spot.glow <= 0) return 0;
    if (spot.glow > 1) return spot.glow;
    const { x, y, z } = glow.at.value;
    const way = { x: x - spot.x, y: y - spot.y, z: z - spot.z };
    const far = Math.hypot(way.x, way.y, way.z);
    const unit = { x: way.x / far, y: way.y / far, z: way.z / far };
    const seenThrough = Math.exp(-DENSITY.fire * shadeOf(spots, spot, unit, far));
    return (spot.glow * glow.power.value * seenThrough) / (1 + (far / FIRE_REACH) ** 2);
  };

  const write = () => {
    eye.copy(seen);
    const far = spots.map(({ x, y, z }) => (x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2);
    const order = spots.map((_, index) => index).sort((a, b) => far[b] - far[a]);
    const sun = air.uniforms.uSun.value;
    order.forEach((index, at) => {
      const spot = spots[index];
      place.setXYZW(at, spot.x, spot.y, spot.z, spot.size);
      look.setXYZW(at, seeds[index], spot.age, spot.cover, spot.dirt);
      const density = spot.dirt === WISP ? DENSITY.wisp : DENSITY.sun;
      const sunny = Math.exp(-density * shadeOf(spots, spot, sun, Infinity));
      light.setXY(at, sunny, fireOn(spot));
    });
    geometry.instanceCount = order.length;
    [place, look, light].forEach((list) => {
      list.needsUpdate = true;
    });
  };

  const gather = () => {
    spots = [];
    seeds = [];
    if (state && state.map === null) {
      const now = state;
      emitters.forEach((emitter, kind) =>
        emitter(now, clock).forEach((spot, index) => {
          if (spot.cover <= 0 || spots.length >= MOST) return;
          spots.push(spot);
          seeds.push((kind * 0.37 + index * 0.618034) % 1);
        }),
      );
    }
    mesh.visible = spots.length > 0;
    if (mesh.visible) write();
  };

  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    seen.copy(camera.position);
  };
  return {
    mesh,
    setState(next: AssemblyState) {
      state = next;
      uGroundY.value = next.pad.groundY - 1;
      gather();
    },
    update(deltaSeconds) {
      if (!mesh.visible) return false;
      const drifting = !stillness && !software && state !== null && isDrifting(state);
      if (drifting) {
        clock += deltaSeconds;
        gather();
        return true;
      }
      if (eye.distanceTo(seen) < RESORT * eye.length()) return false;
      write();
      return true;
    },
  };
}

function isDrifting({ pad, pieces }: AssemblyState): boolean {
  return (pad.vapour > 0 && pad.groundY > -500) || pieces.boosterWest.state === 'away';
}
