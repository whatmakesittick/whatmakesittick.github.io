import { lerp, smoothstep } from '@core/math';
import type { Point, ReactionReading } from '../../ids';
import { MEETING_PHI, MERGE_ENDS } from '../../model';

export const NUCLEON_RADIUS_M = 0.04;

export const NUCLEON_IDS = [
  'deuteronProton',
  'deuteronNeutron',
  'tritonProton',
  'tritonNeutron',
  'tritonSpareNeutron',
] as const;

export type NucleonId = (typeof NUCLEON_IDS)[number];

type Offset = readonly [along: number, outward: number, up: number];
type Centre = 'deuteron' | 'triton' | 'helium' | 'neutron';

interface Journey {
  readonly from: Centre;
  readonly to: Centre;
  readonly before: Offset;
  readonly packed: Offset;
  readonly after: Offset;
}

const PAIR = 1;
const TRIPLET = 1.155;
const LEAN = { along: -0.62, up: 0.78 } as const;
const PACKED_SHIFT = -0.5;
const PACKED_NEUTRON = 2.2;
const HALF = 0.5;
const SIDE = 0.866;
const GATHER = { from: 0.2, to: 0.36 } as const;
const PART = { from: MERGE_ENDS, to: 0.48 } as const;

const COS = Math.cos(MEETING_PHI);
const SIN = Math.sin(MEETING_PHI);

function heliumJourney(from: Centre, before: Offset, outward: number, across: number): Journey {
  const [along, up] = [across * LEAN.along, across * LEAN.up];
  return {
    from,
    to: 'helium',
    before,
    packed: [along, outward + PACKED_SHIFT, up],
    after: [along, outward, up],
  };
}

const JOURNEYS: Readonly<Record<NucleonId, Journey>> = {
  deuteronProton: heliumJourney('deuteron', [0, -PAIR, 0], -1, -1),
  deuteronNeutron: {
    from: 'deuteron',
    to: 'neutron',
    before: [0, PAIR, 0],
    packed: [0, PACKED_NEUTRON, 0],
    after: [0, 0, 0],
  },
  tritonProton: heliumJourney('triton', [0, -TRIPLET, 0], 1, 1),
  tritonNeutron: heliumJourney('triton', [0, TRIPLET * HALF, TRIPLET * SIDE], 1, -1),
  tritonSpareNeutron: heliumJourney('triton', [0, TRIPLET * HALF, -TRIPLET * SIDE], -1, 1),
};

function mixed(a: Offset, b: Offset, share: number): Offset {
  return [lerp(a[0], b[0], share), lerp(a[1], b[1], share), lerp(a[2], b[2], share)];
}

function placed(centre: Point, [along, outward, up]: Offset): Point {
  const reach = NUCLEON_RADIUS_M;
  return [
    centre[0] + (along * COS + outward * SIN) * reach,
    centre[1] + up * reach,
    centre[2] + (outward * COS - along * SIN) * reach,
  ];
}

export function nucleonPlace(id: NucleonId, reaction: ReactionReading): Point {
  const { from, to, before, packed, after } = JOURNEYS[id];
  const { share } = reaction;
  const gathered = smoothstep(share, GATHER.from, GATHER.to);
  const parted = smoothstep(share, PART.from, PART.to);
  const offset = parted > 0 ? mixed(packed, after, parted) : mixed(before, packed, gathered);
  return placed(reaction[share < PART.from ? from : to], offset);
}
