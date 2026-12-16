import { Color, DynamicDrawUsage, InstancedBufferAttribute, PlaneGeometry, Vector3 } from 'three';
import type { InstancedMesh } from 'three';
import type { VehicleReading } from '../../../ids';
import { lerp, smoothstep } from '@core/math';
import { SUN, sunDirection } from '../../../theme';
import { instancedOf } from '../context';
import type { PartContext } from '../context';
import { MOUNT_LOOK } from '../../constants';
import { DUST, FROST, RENDER_ORDER, WISPS, WORLD_LIGHT } from './constants';
import type { Jet } from './jet';
import { glowMaterial, value } from './materials';
import type { Flow } from './materials';
import { PUFF_FRAGMENT, PUFF_VERTEX } from './shaders';

type Kind = (typeof DUST.kinds)[number];

interface Puff {
  kind?: Kind | typeof FROST;
  tone: Color;
  life: number;
  phase: number;
  cos: number;
  sin: number;
  scale: number;
}

const VEC4 = 4;
const SOURCE_FIELDS = 4;
const FADE_IN = 0.08;
const FADE_POWER = 0.8;
const SCALE_JITTER = [0.7, 1.3] as const;
const WARM_GAIN = 3.2;
const RISE_POWER = 1.2;
const FROST_FADE = 1.5;

function write(
  array: Float32Array,
  offset: number,
  x: number,
  y: number,
  z: number,
  w: number,
): void {
  array[offset] = x;
  array[offset + 1] = y;
  array[offset + 2] = z;
  array[offset + 3] = w;
}

function deckHeight(x: number, z: number): number {
  const beyond = Math.max(Math.abs(x), Math.abs(z)) - MOUNT_LOOK.deckHalf;
  return MOUNT_LOOK.deckTop * (1 - smoothstep(beyond, 0, DUST.fallRun));
}

function seeded(index: number, salt: number): number {
  const wave = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return wave - Math.floor(wave);
}

interface PuffSpec {
  count: number;
  tone: string;
  life: readonly [number, number];
}

function seededPuff(key: number, spec: PuffSpec, kind?: Puff['kind']): Puff {
  const angle = seeded(key, 1) * Math.PI * 2;
  return {
    kind,
    tone: new Color(spec.tone).multiplyScalar(DUST.lightShare),
    life: lerp(spec.life[0], spec.life[1], seeded(key, 2)),
    phase: seeded(key, 3),
    cos: Math.cos(angle),
    sin: Math.sin(angle),
    scale: lerp(SCALE_JITTER[0], SCALE_JITTER[1], seeded(key, 4)),
  };
}

function puffsOf(): Puff[] {
  const specs: readonly (readonly [PuffSpec, Puff['kind']?])[] = [
    ...DUST.kinds.map((kind) => [kind, kind] as const),
    [WISPS],
    [FROST, FROST],
  ];
  let key = 0;
  return specs.flatMap(([spec, kind]) =>
    Array.from({ length: spec.count }, () => seededPuff(key++, spec, kind)),
  );
}

export class Dust {
  readonly mesh: InstancedMesh;
  private readonly puffs = puffsOf();
  private readonly sources = new Float32Array(DUST.lags * SOURCE_FIELDS);
  private readonly place = new Float32Array(this.puffs.length * VEC4);
  private readonly tone = new Float32Array(this.puffs.length * VEC4);
  private readonly attributes: InstancedBufferAttribute[];
  private readonly hit = value(new Vector3());
  private readonly root = value(new Vector3());
  private readonly warm = value(0);
  private readonly contact = new Vector3();
  private wisps = 0;
  private frost = -1;
  private rider: Jet | undefined;

  constructor(context: PartContext, flow: Flow) {
    const geometry = new PlaneGeometry(1, 1);
    this.attributes = [this.place, this.tone].map((array) =>
      new InstancedBufferAttribute(array, VEC4).setUsage(DynamicDrawUsage),
    );
    geometry.setAttribute('aPuff', this.attributes[0]);
    geometry.setAttribute('aTone', this.attributes[1]);
    const uniforms = {
      ...flow,
      uHit: this.hit,
      uRoot: this.root,
      uWarm: this.warm,
      uFlame: value(new Color(WORLD_LIGHT.tone).multiplyScalar(WARM_GAIN)),
      uSun: value(new Vector3(...sunDirection(SUN))),
    };
    const material = glowMaterial(context, uniforms, PUFF_VERTEX, PUFF_FRAGMENT, 'smoke');
    this.mesh = instancedOf(context, geometry, material, this.puffs.length);
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
    this.mesh.renderOrder = RENDER_ORDER.dust;
    this.mesh.visible = false;
  }

  setSources(jets: readonly Jet[], warm: number): void {
    let strongest = 0;
    this.sources.fill(0);
    jets.forEach(({ hit, strength }, index) => {
      write(this.sources, index * SOURCE_FIELDS, hit[0], hit[1], hit[2], strength);
      strongest = Math.max(strongest, strength);
    });
    this.warm.value = warm;
    this.rider = jets[0];
    this.hit.value.fromArray(this.rider.hit);
    this.root.value.fromArray(this.rider.root);
    this.wisps = warm > 0 ? this.rider.push * Math.min(1, this.rider.thrust / DUST.jetEngines) : 0;
    this.mesh.visible = strongest > DUST.shown || this.wisps > WISPS.shown;
  }

  setCatch(vehicle: VehicleReading, age: number): void {
    this.contact.fromArray(vehicle.catchCentre);
    this.frost = age < FROST.life[1] ? age : -1;
    if (this.frost >= 0) this.mesh.visible = true;
  }

  layout(seconds: number): boolean {
    if (!this.mesh.visible) return false;
    this.puffs.forEach((puff, index) => this.placePuff(puff, index, seconds));
    this.attributes.forEach((attribute) => (attribute.needsUpdate = true));
    return true;
  }

  private source(age: number, field: number): number {
    const position = Math.min(age / DUST.lagStep, DUST.lags - 1);
    const index = Math.min(Math.floor(position), DUST.lags - 2);
    const from = this.sources[index * SOURCE_FIELDS + field];
    const to = this.sources[(index + 1) * SOURCE_FIELDS + field];
    return lerp(from, to, position - index);
  }

  private hide(offset: number): void {
    this.place[offset + 3] = 0;
    this.tone[offset + 3] = 0;
  }

  private shade(offset: number, tone: Color, alpha: number): void {
    write(this.tone, offset, tone.r, tone.g, tone.b, alpha);
  }

  private placePuff(puff: Puff, index: number, seconds: number): void {
    const { kind, life } = puff;
    const share = (seconds / life + puff.phase) % 1;
    const offset = index * VEC4;
    const fade = smoothstep(share, 0, FADE_IN) * (1 - share) ** FADE_POWER;
    if (!kind) return this.placeWisp(puff, offset, share, fade);
    if (!('reach' in kind)) return this.placeFrost(puff, offset);
    const age = share * life;
    const strength = this.source(age, 3);
    if (strength <= DUST.shown) return this.hide(offset);
    const radius = kind.start + kind.reach * Math.sqrt(strength) * (1 - Math.exp(-age * kind.rate));
    const grown = lerp(DUST.sizeFloor, 1, strength) * puff.scale;
    const size = lerp(kind.size[0], kind.size[1], Math.sqrt(share)) * grown;
    const x = this.source(age, 0) + puff.cos * radius;
    const z = this.source(age, 2) + puff.sin * radius + DUST.windZ * kind.wind * age;
    const deck = this.source(age, 1) / MOUNT_LOOK.deckTop;
    const rise = deck * deckHeight(x, z) + size * kind.lift + kind.rise * age;
    write(this.place, offset, x, Math.min(rise, DUST.ceiling - size / 2), z, size);
    this.shade(offset, puff.tone, kind.alpha * strength * fade);
  }

  private placeFrost(puff: Puff, offset: number): void {
    const share = this.frost / puff.life;
    if (this.frost < 0 || share >= 1) return this.hide(offset);
    const side = puff.phase < 1 / 2 ? 1 : -1;
    const spread = lerp(FROST.spread[0], FROST.spread[1], Math.sqrt(share)) * puff.scale;
    const size = lerp(FROST.size[0], FROST.size[1], Math.sqrt(share)) * puff.scale;
    write(
      this.place,
      offset,
      this.contact.x + puff.cos * spread,
      this.contact.y - FROST.drop * this.frost * this.frost + puff.sin * spread * puff.phase,
      this.contact.z + side * (FROST.block + Math.abs(puff.sin) * spread),
      size,
    );
    const fade = smoothstep(share, 0, FADE_IN) * (1 - share) ** FROST_FADE;
    this.shade(offset, puff.tone, FROST.alpha * fade);
  }

  private placeWisp(puff: Puff, offset: number, share: number, fade: number): void {
    const jet = this.rider;
    if (!jet || this.wisps <= WISPS.shown) return this.hide(offset);
    const radial = lerp(WISPS.start[0], WISPS.end[0], Math.sqrt(share)) * puff.scale;
    const rise = lerp(WISPS.start[1], WISPS.end[1], share ** RISE_POWER);
    const across = puff.cos * radial;
    const cos = Math.cos(jet.tilt);
    const sin = Math.sin(jet.tilt);
    const [x, y, z] = jet.root;
    const size = lerp(WISPS.size[0], WISPS.size[1], share) * puff.scale;
    write(
      this.place,
      offset,
      x + across * cos - rise * sin,
      y + across * sin + rise * cos,
      z + puff.sin * radial,
      size,
    );
    this.shade(offset, puff.tone, WISPS.alpha * this.wisps * fade);
  }
}
