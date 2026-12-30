import { SKY } from '../../theme';

export const KIND = {
  matte: 0,
  plaster: 1,
  stone: 2,
  metal: 3,
  window: 4,
  lens: 5,
  leaf: 6,
} as const;

type Kind = (typeof KIND)[keyof typeof KIND];

export interface Skin {
  readonly tone: string;
  readonly kind: Kind;
}

export const SKINS = {
  plaster: { tone: '#fbf8f0', kind: KIND.plaster },
  shade: { tone: '#cfc9bc', kind: KIND.plaster },
  roof: { tone: '#a8443a', kind: KIND.matte },
  plinth: { tone: '#7d7b76', kind: KIND.stone },
  sandstone: { tone: '#b59f7c', kind: KIND.stone },
  capstone: { tone: '#c6b594', kind: KIND.stone },
  lantern: { tone: '#33393c', kind: KIND.metal },
  dome: { tone: '#4a5254', kind: KIND.metal },
  window: { tone: '#39424a', kind: KIND.window },
  lens: { tone: '#8fa39a', kind: KIND.lens },
  bark: { tone: '#7c7264', kind: KIND.matte },
  leaf: { tone: '#4f6b32', kind: KIND.leaf },
  shrub: { tone: '#646a45', kind: KIND.leaf },
  agave: { tone: '#6f8a72', kind: KIND.leaf },
  canvas: { tone: '#2f6f8f', kind: KIND.matte },
  canvasRed: { tone: '#b4513a', kind: KIND.matte },
  frame: { tone: '#b9bdbf', kind: KIND.metal },
  black: { tone: '#1d1f22', kind: KIND.metal },
  straw: { tone: '#d8bd84', kind: KIND.matte },
  ribbon: { tone: '#3a2f2a', kind: KIND.matte },
  hullBlue: { tone: '#2c5f8a', kind: KIND.matte },
  hullWhite: { tone: '#eceae4', kind: KIND.matte },
  hullRed: { tone: '#a5382c', kind: KIND.matte },
} as const satisfies Record<string, Skin>;

export const TONES = {
  drySoil: '#a48f66',
  dryGrass: SKY.dryGrass,
  pine: SKY.pine,
  limestone: SKY.limestone,
  shoreRock: '#6f675b',
  slab: '#cbbfa8',
  joint: '#7f7463',
  pink: '#ff5a7a',
  glasses: '#ff9a3c',
  cardboard: '#6b5a44',
} as const;
