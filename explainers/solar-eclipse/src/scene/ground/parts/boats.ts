import type { BufferGeometry } from 'three';
import { curveDropM } from '../../../model';
import { azel } from '../../stage';
import { SKINS } from '../finishes';
import type { Skin } from '../finishes';
import { Solids } from '../geometry/solids';
import type { Point } from '../geometry/solids';

interface Boat {
  readonly azimuthDeg: number;
  readonly awayM: number;
  readonly turn: number;
  readonly sway: number;
  readonly lights: readonly (readonly [at: Point, tone: string, size: number])[];
  readonly geometry: () => BufferGeometry;
}

const STATIONS = [-0.5, -0.42, -0.2, 0.1, 0.32, 0.45, 0.5] as const;
const FULLNESS = [0.72, 0.86, 1, 1, 0.74, 0.34, 0.03] as const;
const SHEER = [0.12, 0.05, 0, 0.03, 0.2, 0.42, 0.55] as const;

function hull(
  solids: Solids,
  long: number,
  wide: number,
  deck: number,
  skin: Skin,
  band: Skin,
): void {
  const rings = (levels: readonly (readonly [y: number, share: number])[]) =>
    levels.map(([y, share]) => [
      ...STATIONS.map((x, step): Point => [
        x * long * (0.94 + 0.06 * (y / deck)),
        y + SHEER[step] * Math.max(y, 0) * 0.8,
        (FULLNESS[step] * share * wide) / 2,
      ]),
      ...[...STATIONS.keys()]
        .reverse()
        .map((step): Point => [
          STATIONS[step] * long * (0.94 + 0.06 * (y / deck)),
          y + SHEER[step] * Math.max(y, 0) * 0.8,
          (-FULLNESS[step] * share * wide) / 2,
        ]),
    ]);
  solids.loft(
    rings([
      [-0.5, 0.7],
      [deck * 0.62, 0.94],
    ]),
    skin,
  );
  solids.loft(
    rings([
      [deck * 0.62, 0.95],
      [deck, 1],
    ]),
    band,
  );
  const [port, across] = [rings([[deck * 0.8, 0.96]])[0], STATIONS.length];
  const starboard = [...port.slice(across)].reverse();
  solids.loft([port.slice(0, across), starboard], SKINS.shade, false);
}

function fisher(skin: Skin): () => BufferGeometry {
  return () => {
    const solids = new Solids();
    hull(solids, 9.6, 3.1, 1.25, skin, SKINS.hullWhite);
    solids.box([-1.6, 0.9, 0], [2.4, 2.1, 1.8], SKINS.hullWhite, skin);
    solids.box([-0.42, 1.9, 0], [0.08, 0.75, 1.5], SKINS.window);
    solids.box([-1.6, 1.9, 0], [1.7, 0.65, 1.86], SKINS.window);
    solids.rod([-1.9, 3, 0], [-1.9, 6.2, 0], 0.05, SKINS.frame);
    solids.rod([2.6, 1.2, 0], [2.6, 4.3, 0], 0.05, SKINS.frame);
    solids.rod([-1.9, 5.8, 0], [2.6, 4.2, 0], 0.02, SKINS.black);
    solids.rod([2.6, 4.2, 0], [4.9, 1.9, 0], 0.02, SKINS.black);
    return solids.build();
  };
}

function ferry(): BufferGeometry {
  const solids = new Solids();
  hull(solids, 96, 17, 8, SKINS.hullRed, SKINS.hullWhite);
  solids.box([-5, 7.4, 0], [70, 5.2, 15], SKINS.hullWhite);
  solids.box([-5, 9.2, 0], [70.4, 1.4, 15.2], SKINS.window);
  solids.box([-2, 12.6, 0], [52, 4.2, 13], SKINS.hullWhite);
  solids.box([-2, 14, 0], [52.4, 1.3, 13.2], SKINS.window);
  solids.box([20, 16.8, 0], [9, 3.4, 13.4], SKINS.hullWhite);
  solids.box([21, 18, 0], [9, 1.2, 13.6], SKINS.window);
  solids.box([-18, 16.8, 0], [7, 6.4, 5], SKINS.hullRed);
  solids.rod([20, 20, 0], [20, 29, 0], 0.3, SKINS.frame);
  return solids.build();
}

const FISHER_LIGHTS: Boat['lights'] = [
  [[-1.9, 6.3, 0], '#fff2d8', 6],
  [[-0.4, 2.2, -0.9], '#ffb45e', 4],
];

export const BOATS: readonly Boat[] = [
  {
    azimuthDeg: 73,
    awayM: 430,
    turn: 0.5,
    sway: 0.05,
    lights: FISHER_LIGHTS,
    geometry: fisher(SKINS.hullBlue),
  },
  {
    azimuthDeg: 88.6,
    awayM: 860,
    turn: 2.5,
    sway: 0.04,
    lights: FISHER_LIGHTS,
    geometry: fisher(SKINS.hullRed),
  },
  {
    azimuthDeg: 92.4,
    awayM: 5600,
    turn: -1.95,
    sway: 0,
    lights: [
      [[20, 29, 0], '#fff2d8', 5],
      [[24, 17, 0], '#ffcf8a', 4],
      [[8, 12, 0], '#ffc377', 5],
      [[-10, 12, 0], '#ffc377', 5],
      [[-30, 10, 0], '#ffc377', 5],
    ],
    geometry: ferry,
  },
];

export function boatPlace({ azimuthDeg, awayM }: Pick<Boat, 'azimuthDeg' | 'awayM'>): Point {
  const { x, z } = azel(azimuthDeg, 0).multiplyScalar(awayM);
  return [x, -curveDropM(awayM), z];
}
