import { CREEK, SZR } from './geography';

export type Kind = 'villa' | 'ware' | 'mid' | 'skyline';
type Range = readonly [number, number];

export interface District {
  readonly kind: Kind;
  readonly x: Range;
  readonly z: Range;
  readonly block: number;
  readonly fill: number;
  readonly detail?: boolean;
  readonly far?: boolean;
  readonly angle?: number;
  readonly towers: number;
  readonly height: Range;
}

export const STYLE = {
  villa: 0,
  mid: 1,
  glass: 2,
  ware: 3,
  fins: 4,
  plain: 5,
  park: 6,
  palm: 7,
} as const;

export const PALETTE = {
  villa: ['#efe9dd', '#e3d1b4', '#f5f2ec', '#d9c3a1', '#e8cba0', '#c9ad86', '#dcd7cf', '#e6d3b8'],
  ware: ['#cfc7b9', '#bcb6ac', '#d6cfc2', '#a8aeb2', '#c8bca7', '#9fa7a4', '#c4b49a'],
  mid: ['#e7dcc8', '#d6ccbb', '#efe8dc', '#c9bca4', '#dcd5ca', '#bfb19a', '#e2cfb2'],
  glass: ['#5b7d93', '#7593a5', '#4c687a', '#8aa3b0', '#687886', '#9c8c74', '#5f8a8c'],
  fins: ['#e6e3dc', '#dcd8d0', '#d1cec7', '#e2d9ca'],
  palm: ['#4f6b33', '#5a7438', '#46602f'],
  car: ['#f1f1ef', '#c9ccd0', '#1c1e22', '#8a8f96', '#a3251f', '#26446b', '#e8e2d2'],
} as const;

const EAST = CREEK.x + 200;
const NONE: Range = [0, 0];
const LOW: Range = [12, 40];
const COAST_YAW = 0.4;

export function districtPivot({ x, z }: District): readonly [number, number] {
  return [(x[0] + x[1]) / 2, (z[0] + z[1]) / 2];
}

export const DISTRICTS: readonly District[] = [
  {
    kind: 'ware',
    x: [-2600, 1500],
    z: [-560, -40],
    block: 85,
    fill: 0.85,
    detail: true,
    towers: 0,
    height: NONE,
  },
  {
    kind: 'ware',
    x: [-2600, 1500],
    z: [40, 300],
    block: 85,
    fill: 0.8,
    detail: true,
    towers: 0,
    height: NONE,
  },
  {
    kind: 'ware',
    x: [-2500, 1600],
    z: [1650, 2100],
    block: 140,
    fill: 0.7,
    detail: true,
    towers: 0,
    height: NONE,
  },
  {
    kind: 'villa',
    x: [-1000, 1400],
    z: [-1150, -560],
    block: 64,
    fill: 0.85,
    detail: true,
    towers: 0,
    height: NONE,
  },
  {
    kind: 'villa',
    x: [-2600, -1000],
    z: [-1150, -560],
    block: 64,
    fill: 0.85,
    towers: 0,
    height: NONE,
  },
  {
    kind: 'mid',
    x: [-3200, 1600],
    z: [-4400, -1150],
    block: 130,
    fill: 0.55,
    towers: 0.06,
    height: LOW,
  },
  {
    kind: 'mid',
    x: [-3000, 1500],
    z: [2100, 4400],
    block: 150,
    fill: 0.4,
    towers: 0.05,
    height: LOW,
  },
  {
    kind: 'mid',
    x: [EAST, SZR.startX],
    z: [-1200, -60],
    block: 100,
    fill: 0.7,
    towers: 0.08,
    height: [12, 38],
  },
  {
    kind: 'villa',
    x: [EAST - 600, 5400],
    z: [-200, 4300],
    block: 60,
    fill: 0.85,
    angle: COAST_YAW,
    towers: 0.03,
    height: [14, 36],
  },
  {
    kind: 'villa',
    x: [5900, 6850],
    z: [900, 4000],
    block: 60,
    fill: 0.85,
    towers: 0,
    height: NONE,
  },
  {
    kind: 'villa',
    x: [SZR.startX, 6600],
    z: [-380, -60],
    block: 60,
    fill: 0.8,
    towers: 0,
    height: NONE,
  },
  {
    kind: 'mid',
    x: [SZR.startX + 900, 9000],
    z: [-2800, -1000],
    block: 140,
    fill: 0.35,
    towers: 0.03,
    height: [10, 30],
  },
  {
    kind: 'villa',
    x: [5400, 6850],
    z: [60, 400],
    block: 70,
    fill: 0.85,
    detail: true,
    towers: 0.02,
    height: [14, 30],
  },
  {
    kind: 'villa',
    x: [5000, 6850],
    z: [400, 1500],
    block: 60,
    fill: 0.85,
    towers: 0.04,
    height: [14, 34],
  },
  {
    kind: 'mid',
    x: [6850, 7900],
    z: [60, 1300],
    block: 90,
    fill: 0.75,
    detail: true,
    towers: 0.12,
    height: [18, 48],
  },
  {
    kind: 'mid',
    x: [6300, 7300],
    z: [-150, 60],
    block: 90,
    fill: 0.7,
    detail: true,
    towers: 0,
    height: [9, 20],
  },
  {
    kind: 'mid',
    x: [7300, 10000],
    z: [-1000, 0],
    block: 110,
    fill: 0.6,
    towers: 0.1,
    height: [15, 45],
  },
  {
    kind: 'skyline',
    x: [-3000, 10500],
    z: [-7000, -4500],
    block: 230,
    fill: 0.5,
    far: true,
    towers: 1,
    height: [60, 220],
  },
];
