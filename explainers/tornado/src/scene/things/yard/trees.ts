import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  DoubleSide,
  FloatType,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  RGBAFormat,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import { smoothstep } from '@core/math';
import { seededRandom } from '@core/random';
import type { Random } from '@core/random';
import type { Plan } from '../../../ids';
import { HOUSE_WIND_DEG, towardsBearing } from '../../../model';
import { Passage } from '../follower';
import { placeInYard } from './places';
import type { ThingContext } from '../thing';
import { BREAKS, bendOf, leavesLeft } from './gust';
import { LEAF_FRAGMENT, LEAF_VERTEX, WOOD_FRAGMENT, WOOD_VERTEX } from './treeShader';

interface Tree {
  readonly at: Plan;
  readonly highM: number;
  readonly fate: 'uproot' | 'snap' | 'strip';
}

const TREES: readonly Tree[] = [
  { at: [-12.5, -6.5], highM: 10.5, fate: 'snap' },
  { at: [10.2, -9], highM: 9, fate: 'strip' },
  { at: [-15.5, 5], highM: 7.6, fate: 'uproot' },
];
const SEED = 71;
const LEAVES = { software: 300, small: 620, full: 1150 } as const;
const LAID_RAD = 1.47;
const HINGE_M = 2.3;
const SIDES = [7, 5, 4, 3] as const;
const FALL_S = 1.1;
const DEPTH = 5;
const ALWAYS = 2;
const COVER = { smooth: 0.06, hard: 0.5 } as const;

interface Wood {
  readonly places: number[];
  readonly normals: number[];
  readonly stems: number[];
  readonly faces: number[];
  readonly twigs: Vector3[];
}

interface Limb {
  readonly from: Vector3;
  readonly way: Vector3;
  readonly long: number;
  readonly thick: number;
  readonly level: number;
  readonly holds: number;
}

function grow(wood: Wood, tree: number, limb: Limb, random: Random): void {
  const { from, way, long, thick, level } = limb;
  const rings = level ? 3 : 6;
  const sides = SIDES[Math.min(level, SIDES.length - 1)];
  const first = wood.places.length / 3;
  const aside = new Vector3(way.y, -way.x, way.z * 0.3 + 0.1).cross(way).normalize();
  const third = aside.clone().cross(way).normalize();
  const spot = from.clone();
  const heading = way.clone();
  const holds = level > 1 ? Math.min(limb.holds, 0.15 + 0.85 * random()) : limb.holds;
  const spots: Vector3[] = [];
  for (let ring = 0; ring <= rings; ring += 1) {
    const share = ring / rings;
    const flare = level ? 1 : 1 + 0.9 * Math.exp(-share * 14);
    const radius = thick * (1 - 0.42 * share) * flare;
    for (let side = 0; side < sides; side += 1) {
      const turn = (side / sides) * Math.PI * 2;
      const out = aside
        .clone()
        .multiplyScalar(Math.cos(turn))
        .addScaledVector(third, Math.sin(turn));
      const place = spot.clone().addScaledVector(out, radius);
      wood.places.push(place.x, place.y, place.z);
      wood.normals.push(out.x, out.y, out.z);
      wood.stems.push(tree, (level + share) / (DEPTH + 1), holds);
      if (ring < rings) {
        const at = first + ring * sides + side;
        const next = first + ring * sides + ((side + 1) % sides);
        wood.faces.push(at, at + sides, next, next, at + sides, next + sides);
      }
    }
    spots.push(spot.clone());
    heading.x += (random() - 0.5) * (level ? 0.5 : 0.16);
    heading.z += (random() - 0.5) * (level ? 0.5 : 0.16);
    heading.y += level ? 0.06 : 0;
    heading.normalize();
    spot.addScaledVector(heading, long / rings);
  }
  if (level >= DEPTH - 2) wood.twigs.push(...spots.slice(1));
  if (level >= DEPTH - 1) return;
  const children = level ? 3 + Math.floor(random() * 2) : 8;
  const spin = random() * Math.PI * 2;
  for (let child = 0; child < children; child += 1) {
    const share = level
      ? 0.35 + 0.65 * ((child + random()) / children)
      : 0.3 + (0.7 * child) / (children - 1);
    const at = spots[Math.min(rings, Math.round(share * rings))];
    const turn = spin + child * 2.4;
    const open = level ? 0.75 : 1.15 - 0.75 * share;
    const next = new Vector3(Math.cos(turn) * open, 1 - 0.45 * open, Math.sin(turn) * open)
      .addScaledVector(way, level ? 0.9 : 0)
      .normalize();
    grow(
      wood,
      tree,
      {
        from: at.clone(),
        way: next,
        long: long * (level ? 0.62 : 0.52) * (0.8 + 0.4 * random()),
        thick: Math.max(thick * (level ? 0.52 : 0.42) * (1 - 0.3 * share), 0.012),
        level: level + 1,
        holds,
      },
      random,
    );
  }
}

export class Trees {
  readonly root = new Group();
  private readonly stands: DataTexture;
  private readonly values = new Float32Array(TREES.length * 2 * 4);
  private readonly falls = TREES.map(() => new Passage(FALL_S));
  private readonly uniforms;
  private readonly meshes: readonly Mesh<BufferGeometry, ShaderMaterial>[];

  constructor({ shared, quality, landAt }: ThingContext) {
    const random = seededRandom(SEED);
    const wood: Wood = { places: [], normals: [], stems: [], faces: [], twigs: [] };
    const leaves: number[] = [];
    const twigs: number[] = [];
    TREES.forEach(({ at, highM }, tree) => {
      const [x, z] = placeInYard(at);
      const foot = new Vector3(x, landAt(x, z) - 0.1, z);
      wood.twigs.length = 0;
      const trunk = { from: foot, way: new Vector3(0.03, 1, 0.02).normalize(), long: highM * 0.74 };
      grow(wood, tree, { ...trunk, thick: highM * 0.021, level: 0, holds: ALWAYS }, random);
      this.values.set([foot.x, foot.y, foot.z, highM], tree * 4);
      for (let leaf = 0; leaf < LEAVES[quality]; leaf += 1) {
        const twig = wood.twigs[Math.floor(random() * wood.twigs.length)];
        const spread = highM * 0.05;
        const size = highM * (0.045 + 0.035 * random());
        leaves.push(
          twig.x + (random() - 0.5) * spread,
          twig.y + (random() - 0.5) * spread,
          twig.z + (random() - 0.5) * spread,
          size,
        );
        twigs.push(random(), random(), random(), tree);
      }
    });
    this.stands = new DataTexture(this.values, TREES.length, 2, RGBAFormat, FloatType);
    const [windX, windZ] = towardsBearing(HOUSE_WIND_DEG);
    this.uniforms = {
      uTrees: { value: this.stands },
      uWind: { value: new Vector2(windX, windZ) },
      uBend: { value: 0 },
      uStirs: { value: 0 },
      uStrip: { value: 0 },
      uLeaves: { value: 1 },
    };
    const trunks = new BufferGeometry()
      .setAttribute('position', new BufferAttribute(new Float32Array(wood.places), 3))
      .setAttribute('normal', new BufferAttribute(new Float32Array(wood.normals), 3))
      .setAttribute('aStem', new BufferAttribute(new Float32Array(wood.stems), 3))
      .setIndex(wood.faces);
    const card = new PlaneGeometry(2, 2);
    const crown = new InstancedBufferGeometry();
    crown.setAttribute('position', card.getAttribute('position'));
    crown.setIndex(card.getIndex());
    crown.setAttribute('aLeaf', new InstancedBufferAttribute(new Float32Array(leaves), 4));
    crown.setAttribute('aTwig', new InstancedBufferAttribute(new Float32Array(twigs), 4));
    crown.instanceCount = leaves.length / 4;
    const isSmooth = quality !== 'software';
    const mesh = (geometry: BufferGeometry, vertexShader: string, fragmentShader: string) =>
      new Mesh(
        geometry,
        new ShaderMaterial({
          vertexShader,
          fragmentShader,
          toneMapped: false,
          side: DoubleSide,
          alphaToCoverage: isSmooth,
          defines: { LEAST_COVER: isSmooth ? COVER.smooth : COVER.hard },
          uniforms: { ...shared, ...this.uniforms },
        }),
      );
    this.meshes = [
      mesh(trunks, WOOD_VERTEX, WOOD_FRAGMENT),
      mesh(crown, LEAF_VERTEX, LEAF_FRAGMENT),
    ];
    this.meshes.forEach((part) => (part.frustumCulled = false));
    this.root.name = 'yardTrees';
    this.root.add(...this.meshes);
  }

  dispose(): void {
    this.stands.dispose();
    this.meshes.forEach(({ geometry, material }) => {
      geometry.dispose();
      material.dispose();
    });
  }

  blow(gustKmh: number, jumps: boolean): void {
    TREES.forEach(({ fate }, tree) =>
      this.falls[tree].go(fate !== 'strip' && gustKmh >= BREAKS[fate].at, jumps),
    );
    const { uBend, uStirs, uStrip, uLeaves } = this.uniforms;
    uBend.value = bendOf(gustKmh);
    uStirs.value = bendOf(gustKmh);
    uStrip.value = smoothstep(gustKmh, BREAKS.strip.from, BREAKS.strip.to);
    uLeaves.value = leavesLeft(gustKmh);
    this.stand();
  }

  update(seconds: number): boolean {
    const falling = this.falls.filter((fall) => fall.update(seconds));
    if (falling.length > 0) this.stand();
    return falling.length > 0;
  }

  private stand(): void {
    TREES.forEach(({ fate }, tree) => {
      const share = this.falls[tree].share ** 2;
      const hinge = fate === 'snap' ? HINGE_M : 0;
      this.values.set([hinge, share * LAID_RAD, share, 0], (TREES.length + tree) * 4);
    });
    this.stands.needsUpdate = true;
  }
}
