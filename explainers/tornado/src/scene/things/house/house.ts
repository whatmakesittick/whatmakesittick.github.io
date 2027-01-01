import {
  DataTexture,
  Euler,
  FloatType,
  Mesh,
  Quaternion,
  RGBAFormat,
  ShaderMaterial,
  Vector4,
} from 'three';
import { clamp, smoothstep } from '@core/math';
import { seededRandom } from '@core/random';
import type { AssemblyState } from '../../../ids';
import { HOUSE_AT, QUIET_GUST_KMH, placeOf } from '../../../model';
import type { HousePiece } from '../../../model';
import { planksGeometry } from '../planks';
import type { Plank } from '../planks';
import type { Thing, ThingContext } from '../thing';
import { buildFittings } from './fittings';
import { PLANK_FRAGMENT, PLANK_VERTEX } from './houseShader';
import { buildLitter } from './litter';
import { Pieces, STILL } from './pieces';
import { buildRoof } from './roof';
import { WallBuilder } from './walls';

const SEED = 83;
const LITTER = { software: 300, small: 700, full: 1400 } as const;
const ROWS = 3;
const STRAINS_KMH = 26;
const SWEEPS = { from: 300, to: 322 } as const;
const STIRS = { from: 90, to: 150 } as const;

function restsOf(pieces: readonly HousePiece[]): readonly Quaternion[] {
  return pieces.map(({ tilt }) =>
    new Quaternion().setFromEuler(new Euler(tilt[0], tilt[1], tilt[2], 'YXZ')).invert(),
  );
}

export class House implements Thing {
  readonly root: Mesh;
  readonly planks: number;
  private readonly pieces = new Pieces();
  private readonly rests: readonly Quaternion[];
  private readonly places: DataTexture;
  private readonly values: Float32Array<ArrayBuffer>;
  private readonly material: ShaderMaterial;
  private readonly turn = new Quaternion();
  private readonly angles = new Euler(0, 0, 0, 'YXZ');
  private gustKmh = -1;

  constructor({ shared, landAt, quality }: ThingContext) {
    const random = seededRandom(SEED);
    const planks: Plank[] = [];
    new WallBuilder(planks, this.pieces).build();
    buildRoof(planks, this.pieces, random);
    buildFittings(planks, this.pieces, random);
    buildLitter(planks, this.pieces, LITTER[quality], random);
    this.planks = planks.length;
    const { list, restOf } = this.pieces;
    this.rests = restsOf(list);
    this.values = new Float32Array(list.length * ROWS * 4);
    this.places = new DataTexture(this.values, list.length, ROWS, RGBAFormat, FloatType);
    this.material = new ShaderMaterial({
      vertexShader: PLANK_VERTEX,
      fragmentShader: PLANK_FRAGMENT,
      toneMapped: false,
      uniforms: {
        ...shared,
        uPlaces: { value: this.places },
        uLevel: { value: landAt(...HOUSE_AT) },
        uOpen: { value: new Vector4(1, 0, 0, 0) },
        uSwept: { value: 0 },
        uStirs: { value: 0 },
      },
    });
    this.root = new Mesh(planksGeometry(planks, restOf, random), this.material);
    this.root.name = 'house';
    this.root.frustumCulled = false;
    this.blow(QUIET_GUST_KMH);
  }

  take({ house }: AssemblyState): void {
    this.root.visible = house !== null;
    if (house && house.gustKmh !== this.gustKmh) this.blow(house.gustKmh);
  }

  update(_stormSeconds: number, tornadoSeconds: number): boolean {
    return this.root.visible && tornadoSeconds > 0;
  }

  dispose(): void {
    this.root.geometry.dispose();
    this.material.dispose();
    this.places.dispose();
  }

  private blow(gustKmh: number): void {
    this.gustKmh = gustKmh;
    const { list } = this.pieces;
    const wide = list.length * 4;
    const { values, turn, angles } = this;
    let [decks, gone] = [0, 0];
    list.forEach((piece, index) => {
      const first = index * 4;
      if (index === STILL) {
        values.set([0, 0, 0, 0], first);
        values.set([0, 0, 0, 1], first + wide);
        return;
      }
      const { at, tilt, share } = placeOf(piece, gustKmh);
      values.set([...at, share], first);
      turn.setFromEuler(angles.set(tilt[0], tilt[1], tilt[2])).multiply(this.rests[index]);
      values.set([turn.x, turn.y, turn.z, turn.w], first + wide);
      const strain = clamp((gustKmh - piece.failsKmh) / STRAINS_KMH + 1, 0, 1) * (1 - share);
      values.set([strain, 0, 0, 0], first + 2 * wide);
      if (piece.kind === 'deck' && piece.failsKmh < 1000) {
        decks += 1;
        gone += share;
      }
    });
    this.places.needsUpdate = true;
    const { uOpen, uSwept, uStirs } = this.material.uniforms;
    uOpen.value.x = 1 - smoothstep(gone / decks, 0, 0.8);
    uSwept.value = smoothstep(gustKmh, SWEEPS.from, SWEEPS.to);
    uStirs.value = smoothstep(gustKmh, STIRS.from, STIRS.to);
  }
}
