import { Matrix4, Vector3 } from 'three';
import { clampedCurve } from '@core/rig/curve';
import type { Key } from '@core/rig/curve';
import { FULL_TURN, lerp } from '@core/math';
import { ripple, sampleField } from '../../../geometry/repair/folds';
import { curvePath } from '../../../geometry/repair/path';
import { turned } from '../../../geometry/repair/solids';
import { tubeGeometry } from '../../../geometry/repair/tube';
import { at, boltRow } from '../hardware';
import { CRUMPLE_TILE, GATHER_TILE } from '../looks';
import type { Parts, RepairKit } from '../looks';
import { TONE } from '../tones';

type Profile = readonly Key<number>[];

interface Shell {
  readonly from: number;
  readonly to: number;
  readonly depth: Profile;
  readonly width: Profile;
  readonly exponent: number;
  readonly seams: readonly number[];
}

const TORSO: Shell = {
  from: -0.045,
  to: 0.53,
  depth: [
    [-0.045, 0.17],
    [0.05, 0.18],
    [0.2, 0.192],
    [0.36, 0.185],
    [0.45, 0.166],
    [0.5, 0.146],
    [0.53, 0.132],
  ],
  width: [
    [-0.045, 0.2],
    [0.05, 0.212],
    [0.2, 0.235],
    [0.34, 0.25],
    [0.42, 0.226],
    [0.48, 0.178],
    [0.53, 0.14],
  ],
  exponent: 2.5,
  seams: [0.02, 0.24],
};
const BRIEF: Shell = {
  from: -0.27,
  to: 0.02,
  depth: [
    [-0.27, 0.02],
    [-0.255, 0.07],
    [-0.2, 0.135],
    [-0.1, 0.166],
    [0.02, 0.168],
  ],
  width: [
    [-0.27, 0.03],
    [-0.255, 0.1],
    [-0.2, 0.165],
    [-0.1, 0.212],
    [0.02, 0.204],
  ],
  exponent: 2.3,
  seams: [0.004],
};
const RESOLUTION = { row: 0.007, cols: 110 } as const;
const STITCH = [0.76, 0.75, 0.72] as const;

function shell(kit: RepairKit, form: Shell, looseness: number, seed: number) {
  const { from, to, exponent } = form;
  const path = curvePath(
    [0, 0.33, 0.66, 1].map((s) => new Vector3(0, lerp(from, to, s), 0)),
    new Vector3(0, 0, 1),
  );
  return tubeGeometry({
    path,
    rows: Math.round(((to - from) / RESOLUTION.row) * kit.detail),
    cols: Math.round(RESOLUTION.cols * kit.detail),
    tile: GATHER_TILE,
    radius: (distance, angle) => {
      const y = from + distance;
      const deep = clampedCurve(form.depth, y);
      const wide = clampedCurve(form.width, y);
      return (
        (Math.abs(Math.cos(angle) / deep) ** exponent +
          Math.abs(Math.sin(angle) / wide) ** exponent) **
        (-1 / exponent)
      );
    },
    height: (distance, angle) => {
      const around = angle / FULL_TURN;
      const y = from + distance;
      const wide = sampleField(kit.crumple, around * 2 + seed, y / CRUMPLE_TILE + seed * 1.3);
      const fine = sampleField(kit.gathers, around * 4 + seed, y / GATHER_TILE);
      const seam = Math.min(1, ...form.seams.map((line) => Math.abs(y - line) / 0.014));
      return (
        looseness * lerp(0.3, 1, seam) * (wide * 1.7 + fine * 0.6) +
        0.004 * ripple(Math.sin(angle) * 2.4, y * 11, Math.cos(angle) * 2.4, seed) -
        (1 - seam) * 0.0025
      );
    },
    shade: (distance) =>
      form.seams.some((line) => Math.abs(from + distance - line) < 0.0035) ? STITCH : [1, 1, 1],
  });
}

export function addTorso(kit: RepairKit, parts: Parts): void {
  parts.add('canvas', shell(kit, TORSO, 1, 0.37), TONE.suit);
}

export function addBrief(kit: RepairKit, parts: Parts): void {
  parts.add('canvas', shell(kit, BRIEF, 1.5, 0.71), TONE.suit);
}

const NECK = { y: 0.497, z: 0.03, tilt: 0.16 } as const;

export function addNeckRing(parts: Parts): void {
  const place = new Matrix4().makeRotationX(NECK.tilt).setPosition(0, NECK.y, NECK.z);
  parts.add(
    'metal',
    turned(
      [
        [0, 0.15],
        [0.004, 0.156],
        [0.02, 0.156],
        [0.022, 0.152],
        [0.034, 0.152],
        [0.036, 0.159],
        [0.052, 0.159],
        [0.056, 0.15],
      ],
      56,
    ),
    TONE.steel,
    place,
  );
  parts.add(
    'paint',
    turned(
      [
        [-0.03, 0.155],
        [-0.022, 0.166],
        [-0.004, 0.166],
        [0, 0.15],
      ],
      56,
    ),
    TONE.hardSuit,
    place,
  );
  for (let i = 0; i < 10; i += 1) {
    const angle = -1.2 + (i / 9) * 2.4;
    boltRow(
      parts,
      at(place, [Math.sin(angle) * 0.156, 0.012, Math.cos(angle) * 0.156], 0, angle),
      [0, 0, 0.002],
      [0, 0, 0.002],
      1,
      0.003,
      TONE.dark,
    );
  }
}
