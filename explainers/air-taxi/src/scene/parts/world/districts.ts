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
  villa: ['#efe4d0', '#e6d6bb', '#f3ede2', '#dcc7a6', '#ead8bd', '#d6bf9c', '#f6f1e8'],
  ware: ['#cfc7b9', '#bcb6ac', '#dad3c6', '#a8aeb2', '#c8bca7', '#e0dbd2'],
  mid: ['#e7dcc8', '#d6ccbb', '#efe8dc', '#c9bca4', '#dcd5ca', '#bfb19a', '#e2cfb2'],
  glass: ['#5b7d93', '#7593a5', '#4c687a', '#8aa3b0', '#687886', '#9c8c74', '#5f8a8c'],
  fins: ['#f1efe9', '#e5e2dc', '#d9d6d0', '#ece4d6'],
  palm: ['#4f6b33', '#5a7438', '#46602f'],
} as const;

const EAST = CREEK.x + 200;
const NONE: Range = [0, 0];
const LOW: Range = [12, 40];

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
  { kind: 'villa', x: [EAST, 5900], z: [60, 4000], block: 60, fill: 0.85, towers: 0, height: NONE },
  {
    kind: 'villa',
    x: [5900, 7300],
    z: [60, 900],
    block: 70,
    fill: 0.85,
    detail: true,
    towers: 0,
    height: NONE,
  },
  {
    kind: 'villa',
    x: [5900, 7300],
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
