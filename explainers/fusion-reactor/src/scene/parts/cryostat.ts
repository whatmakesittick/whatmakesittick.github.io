import { CylinderGeometry, ExtrudeGeometry, Group } from 'three';
import type { BufferGeometry } from 'three';
import { FULL_TURN } from '@core/math';
import { roundedRectShape } from '@core/scene/geometry/extrude';
import { FLOOR_LEVEL, MAGNET } from '../constants';
import type { Point } from '../geometry/profile';
import { revolve } from '../geometry/revolve';
import { add, merged, repeat, turned } from './kit';
import type { Kit } from './kit';

export interface Cryostat {
  readonly group: Group;
  set(presence: number): void;
}

interface Opening {
  readonly width: number;
  readonly height: number;
  readonly radius: number;
}

const LIFT = 6.5;
const FADE_FROM = 0.45;
const BODY: readonly Point[] = [
  [3.65, FLOOR_LEVEL],
  [3.65, -2.5],
  [4.7, -1.6],
  [4.7, 1.35],
  [4.1, 2.45],
  [2.5, 3.08],
  [1.15, 3.3],
  [0.001, 3.34],
];
const BANDS: readonly (readonly [r: number, y: number, tall: number])[] = [
  [4.78, -1.67, 0.12],
  [4.78, 1.3, 0.12],
  [4.2, 2.4, 0.13],
  [3.8, -2.57, 0.12],
  [2.6, 3.02, 0.1],
];
const BAND_DEPTH = 0.3;
const TALL: Opening = { width: 1.06, height: 2.1, radius: 0.2 };
const SMALL: Opening = { width: 0.86, height: 0.72, radius: 0.17 };
const FRAME = 0.1;

function plate({ width, height, radius }: Opening, grow: number, depth: number): BufferGeometry {
  const [right, top] = [width / 2 + grow, height / 2 + grow];
  const shape = roundedRectShape(
    { minA: -right, minB: -top, maxA: right, maxB: top },
    radius + grow,
  );
  return new ExtrudeGeometry(shape, { depth, curveSegments: 5, bevelEnabled: false }).rotateY(
    Math.PI / 2,
  );
}

export function buildCryostat(kit: Kit): Cryostat {
  const group = new Group();
  const start = MAGNET.spacing / 2;
  const facets = (profile: readonly Point[]) => {
    const smooth = revolve(profile, {
      from: start,
      to: start + FULL_TURN,
      segments: MAGNET.count,
    });
    const flat = smooth.toNonIndexed();
    smooth.dispose();
    flat.computeVertexNormals();
    return flat;
  };
  const bands = BANDS.map(([r, y, tall]) =>
    facets([
      [r - BAND_DEPTH, y],
      [r, y],
      [r, y + tall],
      [r - BAND_DEPTH, y + tall],
    ]),
  );
  const steel = kit.finish('cryostat', 'cryostat');
  const dark = kit.finish('cryostat', 'cryostatDark');
  const slope = Math.atan2(0.6, 1.1);
  const windows = (grow: number, depth: number) =>
    merged([
      plate(TALL, grow, depth).translate(4.58, -0.16, 0),
      plate(SMALL, grow, depth).rotateZ(slope).translate(4.3, 1.9, 0),
    ]);
  const places = Array.from({ length: MAGNET.count }, (_, index) => turned(index * MAGNET.spacing));
  const stub = merged([
    new CylinderGeometry(0.17, 0.17, 0.5, 16).translate(3.2, 2.98, 0),
    new CylinderGeometry(0.24, 0.24, 0.07, 16).translate(3.2, 3.23, 0),
  ]);
  add(group, merged([facets(BODY), ...bands]), steel);
  repeat(group, windows(FRAME, 0.15), steel, places);
  repeat(group, windows(0, 0.165), dark, places);
  repeat(
    group,
    stub,
    steel,
    places.filter((_, index) => index % 2 === 0),
  );
  return {
    group,
    set(presence) {
      const gone = 1 - Math.min(1, Math.max(0, presence));
      group.visible = gone < 1;
      group.position.y = gone * gone * (3 - 2 * gone) * LIFT;
      const opacity = 1 - Math.max(0, (gone - FADE_FROM) / (1 - FADE_FROM));
      for (const material of [steel, dark]) {
        material.opacity = opacity;
        if (material.transparent !== opacity < 1) {
          material.transparent = opacity < 1;
          material.needsUpdate = true;
        }
      }
    },
  };
}
