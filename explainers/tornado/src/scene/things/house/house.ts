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
import { HOUSE_AT, QUIET_GUST_KMH, placeOf } from '../../../model';
import type { HousePiece } from '../../../model';
import type { PieceKind } from '../../../ids';
import { Passage } from '../follower';
import { planksGeometry } from '../planks';
import type { Plank } from '../planks';
import type { ThingContext } from '../thing';
import { buildFittings } from './fittings';
import { PLANK_FRAGMENT, PLANK_VERTEX } from './houseShader';
import { buildLitter } from './litter';
import { Pieces, STILL } from './pieces';
import { buildRoof } from './roof';
import { buildRubble } from './rubble';
import { WallBuilder } from './walls';

const SEED = 83;
const LITTER = { software: 300, small: 700, full: 1400 } as const;
const RUBBLE = { software: 260, small: 620, full: 1100 } as const;
const HEAPS = { from: 196, to: 226 } as const;
const ROWS = 3;
const FLIGHT_KMH = 14;
const FLIGHT_S = { least: 0.45, perMetre: 0.012, more: 0.35 } as const;
const STRAINS_KMH = 26;
const SWEEPS = { from: 300, to: 322 } as const;
const TEARS = { from: 140, to: 215 } as const;
const STIRS = { from: 90, to: 150 } as const;

function restsOf(pieces: readonly HousePiece[]): readonly Quaternion[] {
  return pieces.map(({ tilt }) =>
    new Quaternion().setFromEuler(new Euler(tilt[0], tilt[1], tilt[2], 'YXZ')).invert(),
  );
}

export class House {
  readonly root: Mesh;
  readonly planks: number;
  private readonly pieces = new Pieces();
  private readonly rests: readonly Quaternion[];
  private readonly flights: readonly Passage[];
  private gustKmh = QUIET_GUST_KMH;
  private readonly places: DataTexture;
  private readonly values: Float32Array<ArrayBuffer>;
  private readonly material: ShaderMaterial;
  private readonly turn = new Quaternion();
  private readonly angles = new Euler(0, 0, 0, 'YXZ');

  constructor({ shared, landAt, quality }: ThingContext) {
    const random = seededRandom(SEED);
    const planks: Plank[] = [];
    new WallBuilder(planks, this.pieces, random).build();
    buildRoof(planks, this.pieces, random);
    buildFittings(planks, this.pieces, random);
    buildLitter(planks, this.pieces, LITTER[quality], random);
    buildRubble(planks, this.pieces, RUBBLE[quality], random);
    this.planks = planks.length;
    const { list, restOf } = this.pieces;
    this.rests = restsOf(list);
    this.flights = list.map(
      ({ landsM }) =>
        new Passage(FLIGHT_S.least + landsM * FLIGHT_S.perMetre + FLIGHT_S.more * random()),
    );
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
        uHeap: { value: 0 },
        uTorn: { value: 0 },
        uStirs: { value: 0 },
      },
    });
    this.root = new Mesh(planksGeometry(planks, restOf, random), this.material);
    this.root.name = 'house';
    this.root.frustumCulled = false;
  }

  dispose(): void {
    this.root.geometry.dispose();
    this.material.dispose();
    this.places.dispose();
  }

  blow(gustKmh: number, jumps: boolean): void {
    this.gustKmh = gustKmh;
    this.flights.forEach((flight, index) =>
      flight.go(gustKmh >= this.pieces.list[index].failsKmh + FLIGHT_KMH / 2, jumps),
    );
    this.place();
  }

  update(seconds: number): boolean {
    const flying = this.flights.filter((flight) => flight.update(seconds));
    if (flying.length > 0) this.place();
    return flying.length > 0;
  }

  private place(): void {
    const { gustKmh, flights, values, turn, angles } = this;
    const { list } = this.pieces;
    const wide = list.length * 4;
    const standing = { deck: 0, outerWall: 0 };
    list.forEach((piece, index) => {
      const first = index * 4;
      if (index === STILL) {
        values.set([0, 0, 0, 0], first);
        values.set([0, 0, 0, 1], first + wide);
        return;
      }
      const failsKmh = gustKmh - FLIGHT_KMH * flights[index].share;
      const { at, tilt, share } = placeOf({ ...piece, failsKmh }, gustKmh);
      values.set([...at, share], first);
      turn.setFromEuler(angles.set(tilt[0], tilt[1], tilt[2])).multiply(this.rests[index]);
      values.set([turn.x, turn.y, turn.z, turn.w], first + wide);
      const strain = clamp((gustKmh - piece.failsKmh) / STRAINS_KMH + 1, 0, 1) * (1 - share);
      values.set([strain, ...piece.at], first + 2 * wide);
      if (piece.kind === 'deck' || piece.kind === 'outerWall') standing[piece.kind] += 1 - share;
    });
    this.places.needsUpdate = true;
    const { uOpen, uSwept, uStirs, uHeap, uTorn } = this.material.uniforms;
    uHeap.value = smoothstep(gustKmh, HEAPS.from, HEAPS.to);
    uTorn.value = smoothstep(gustKmh, TEARS.from, TEARS.to);
    uOpen.value.x = smoothstep(standing.deck / this.count('deck'), 0.2, 1);
    uOpen.value.y = standing.outerWall / this.count('outerWall');
    uSwept.value = smoothstep(gustKmh, SWEEPS.from, SWEEPS.to);
    uStirs.value = smoothstep(gustKmh, STIRS.from, STIRS.to);
  }

  private count(kind: PieceKind): number {
    return this.pieces.list.filter((piece) => piece.kind === kind).length;
  }
}
