import { DoubleSide } from 'three';
import type { MaterialFinish } from '@core/scene/materials';

const BLACK = '#000000';

function matte(color: string, roughness: number, metalness = 0): MaterialFinish {
  return { color, roughness, metalness, emissive: BLACK, emissiveIntensity: 1 };
}

export const KIT = {
  jacket: '#d45f2a',
  zip: '#3a2a22',
  trousers: '#4a515c',
  gloves: '#474d57',
  glovePad: '#353a42',
  palm: '#6a6157',
  cuffBand: '#1f2226',
  liner: '#2b2e34',
  bootUpper: '#6b5b4a',
  bootTongue: '#5c4e40',
  bootRand: '#2a2826',
  bootLace: '#958b7b',
  bootSole: '#1c1d1f',
  midsole: '#56534f',
  bootStrap: '#2a2a2b',
  helmet: '#e6e8eb',
  goggleFrame: '#1b1c1f',
  lens: '#e8913f',
  strap: '#30343a',
} as const;

export const RIDER_FINISHES = {
  body: matte(KIT.liner, 0.9),
  jacket: { ...matte(KIT.jacket, 0.78), side: DoubleSide },
  trousers: { ...matte('#ffffff', 0.86), vertexColors: true, side: DoubleSide },
  bootUpper: { ...matte('#ffffff', 0.74), vertexColors: true },
  bootSole: { ...matte('#ffffff', 0.92), vertexColors: true },
  gloves: { ...matte('#ffffff', 0.78), vertexColors: true, side: DoubleSide },
  bootStrap: matte(KIT.bootStrap, 0.6),
  helmet: matte(KIT.helmet, 0.42),
  goggleFrame: matte(KIT.goggleFrame, 0.55),
  lens: { ...matte(KIT.lens, 0.12, 0.5), side: DoubleSide },
  strap: matte(KIT.strap, 0.85),
  blocker: matte(BLACK, 1),
} as const satisfies Record<string, MaterialFinish>;

export type RiderFinish = keyof typeof RIDER_FINISHES;
