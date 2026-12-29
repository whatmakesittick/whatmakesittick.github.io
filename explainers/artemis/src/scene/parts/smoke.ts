import {
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  Vector3,
} from 'three';
import { FULL_TURN, clamp, lerp, smoothstep } from '@core/math';
import { seededRandom } from '@core/random';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { AssemblyState } from '../../ids';
import { FLIGHT, placeAt } from '../../model';
import { GROUND_BELOW_ENGINES, METRES_PER_KM } from '../../model/scale';
import { LAYERS, MOUND } from '../constants';
import { SMOKE_FRAGMENT, SMOKE_VERTEX } from '../shaders/smokeShader';
import { COVERING, level, shaded, unpicked, vector } from './context';
import type { PartContext, SceneUnit } from './context';

type Kind = 'steam' | 'burst' | 'trail' | 'chill';

interface Puff {
  readonly kind: Kind;
  readonly born: number;
  readonly seed: number;
  readonly way: number;
  readonly reach: number;
  readonly rise: number;
  readonly size: number;
  readonly drift: number;
}

const COUNTS: Readonly<Record<'full' | 'small', Readonly<Record<Kind, number>>>> = {
  full: { steam: 64, burst: 86, trail: 56, chill: 14 },
  small: { steam: 14, burst: 14, trail: 9, chill: 3 },
};
const SEED = 414;
const PLACE = 4;
const LAST_SECOND = 95;
const DOWN = 28;
const FIRST_EYE = [-160, 90, 280] as const;
const RESORT = 0.06;
const CLOUD_MIDDLE = 14;
const VENT_GLOW = 0.9;

function puffsOf(count: Readonly<Record<Kind, number>>): readonly Puff[] {
  const random = seededRandom(SEED);
  const some = (kind: Kind, make: (share: number, index: number) => Omit<Puff, 'kind' | 'seed'>) =>
    Array.from({ length: count[kind] }, (_, index): Puff => ({
      kind,
      seed: random(),
      ...make(index / count[kind], index),
    }));
  const alongTrench = (index: number) => (index % 2 ? 0 : Math.PI) + (random() - 0.5) * 0.62;
  return [
    ...some('steam', (share, index) => ({
      born: -5.2 + share * 10,
      way: alongTrench(index),
      reach: 60 + 130 * random(),
      rise: 1.5 + 5 * random(),
      size: 10 + 13 * random(),
      drift: random() - 0.5,
    })),
    ...some('burst', (share, index) => ({
      born: 0.05 + share ** 1.3 * 9,
      way: index % 3 === 0 ? random() * FULL_TURN : alongTrench(index),
      reach: (index % 3 === 0 ? 22 : 62) + 110 * random(),
      rise: 2 + 8 * random(),
      size: 12 + 17 * random(),
      drift: random() - 0.5,
    })),
    ...some('trail', (share) => ({
      born: 1.6 + share ** 1.7 * 72,
      way: random() * FULL_TURN,
      reach: 2 + 5 * random(),
      rise: 0.6 * random(),
      size: 9 + 6 * random(),
      drift: random() - 0.5,
    })),
    ...some('chill', (share) => ({
      born: share,
      way: random() * FULL_TURN,
      reach: 5 + 4 * random(),
      rise: random(),
      size: 1.5 + 1.8 * random(),
      drift: random() - 0.5,
    })),
  ];
}

interface Spot {
  x: number;
  y: number;
  z: number;
  size: number;
  age: number;
  cover: number;
  dirt: number;
}

const NOWHERE: Spot = { x: 0, y: 0, z: 0, size: 0, age: 0, cover: 0, dirt: 0 };

function blownAt(puff: Puff, seconds: number): Spot {
  const age = seconds - puff.born;
  if (age <= 0) return NOWHERE;
  const { way, reach, rise, size, drift, kind } = puff;
  const pace = kind === 'burst' ? 2.4 : 3.2;
  const out = 8 + reach * (1 - Math.exp(-age / pace)) + age * 1.6;
  const grown = size * (0.4 + 1.95 * (1 - Math.exp(-age / 3.2)) + age * 0.035);
  const old = smoothstep(age, 24, 70);
  const lifted = rise * age * (0.35 + 0.65 * smoothstep(age, 2, 14)) + grown * 0.55;
  return {
    x: Math.sin(way) * out + drift * out * 0.35 + age * 0.9,
    y: lifted - MOUND.height * smoothstep(out, 60, 110),
    z: Math.cos(way) * out,
    size: grown,
    age,
    cover: smoothstep(age, 0, 0.35) * (1 - old) * (kind === 'steam' ? 0.86 : 0.95),
    dirt: kind === 'steam' ? 0.05 : 0.55 + 0.4 * drift,
  };
}

const PATH = Array.from({ length: LAST_SECOND + 1 }, (_, second) => {
  const { heightKm, downrangeKm } = placeAt(second, FLIGHT);
  return [downrangeKm * METRES_PER_KM, heightKm * METRES_PER_KM] as const;
});

function flownTo(seconds: number): readonly [x: number, y: number] {
  const at = clamp(seconds, 0, LAST_SECOND - 0.001);
  const [low, share] = [Math.floor(at), at % 1];
  return [lerp(PATH[low][0], PATH[low + 1][0], share), lerp(PATH[low][1], PATH[low + 1][1], share)];
}

function trailAt(puff: Puff, seconds: number): Spot {
  const age = seconds - puff.born;
  if (age <= 0) return NOWHERE;
  const [x, y] = flownTo(puff.born);
  const { way, reach, size, drift } = puff;
  const grown = size * (0.7 + 0.42 * Math.min(age, 9) ** 0.7);
  return {
    x: x + Math.sin(way) * reach + drift * age,
    y: Math.max(y + GROUND_BELOW_ENGINES - DOWN, 6) - age * 0.8,
    z: Math.cos(way) * reach,
    size: grown,
    age,
    cover: smoothstep(age, 0.25, 1.2) * 0.94,
    dirt: 0.75,
  };
}

export interface Smoke extends SceneUnit {
  readonly mesh: Mesh;
}

export function buildSmoke(
  context: PartContext,
  fire: { at: { value: Vector3 }; power: { value: number } },
): Smoke {
  const { tracker, software, air } = context;
  const puffs = puffsOf(software ? COUNTS.small : COUNTS.full).filter(
    ({ kind }) => kind !== 'chill',
  );
  const spots: Spot[] = puffs.map(() => NOWHERE);
  const order = puffs.map((_, index) => index);
  const geometry = tracker.track(new InstancedBufferGeometry());
  const quad = new PlaneGeometry(1, 1);
  geometry.setIndex(quad.getIndex());
  geometry.setAttribute('position', quad.getAttribute('position'));
  const place = new InstancedBufferAttribute(new Float32Array(puffs.length * PLACE), PLACE);
  const look = new InstancedBufferAttribute(new Float32Array(puffs.length * PLACE), PLACE);
  geometry.setAttribute('aPlace', place);
  geometry.setAttribute('aLook', look);
  const uGroundY = level(0);
  const uCloudAt = vector();
  const uVent = level(0);
  const material = shaded(
    context,
    UNDIMMED_GROUP,
    { uGroundY, uCloudAt, uVent, uFireAt: fire.at, uFirePower: fire.power },
    { vertexShader: SMOKE_VERTEX, fragmentShader: SMOKE_FRAGMENT, ...COVERING },
  );
  const mesh = unpicked(new Mesh(geometry, material));
  mesh.name = 'smoke';
  mesh.renderOrder = LAYERS.smoke;
  const eye = new Vector3(...FIRST_EYE);
  const seen = new Vector3(...FIRST_EYE);
  const farFrom = (index: number) => {
    const { x, y, z } = spots[index];
    return (x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2;
  };
  const sort = () => {
    eye.copy(seen);
    order.sort((a, b) => farFrom(b) - farFrom(a));
    let shown = 0;
    order.forEach((index) => {
      const { x, y, z, size, age, cover, dirt } = spots[index];
      if (cover <= 0) return;
      place.setXYZW(shown, x, y, z, size);
      look.setXYZW(shown, puffs[index].seed, age, cover, dirt);
      shown += 1;
    });
    geometry.instanceCount = shown;
    place.needsUpdate = true;
    look.needsUpdate = true;
  };
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    seen.copy(camera.position).sub(mesh.position);
  };
  return {
    mesh,
    setState({ seconds, pad, map, run }: AssemblyState) {
      const smoking = map === null && seconds > -5.2 && seconds < LAST_SECOND && run !== undefined;
      mesh.visible = smoking;
      if (!smoking) return;
      mesh.position.set(pad.groundX, pad.groundY, 0);
      uGroundY.value = pad.groundY - 1;
      uCloudAt.value.set(pad.groundX, pad.groundY + CLOUD_MIDDLE, 0);
      uVent.value = VENT_GLOW * fire.power.value * (1 - smoothstep(-pad.groundY, 90, 240));
      puffs.forEach((puff, index) => {
        spots[index] = puff.kind === 'trail' ? trailAt(puff, seconds) : blownAt(puff, seconds);
      });
      sort();
      air.uniforms.uGroundY.value = pad.groundY;
    },
    update() {
      if (!mesh.visible || eye.distanceTo(seen) < RESORT * eye.length()) return false;
      sort();
      return true;
    },
  };
}
