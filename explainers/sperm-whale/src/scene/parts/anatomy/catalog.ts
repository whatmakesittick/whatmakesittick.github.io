import type { BodyId } from '../../../ids';
import type { AnatomyLook } from './anatomyMaterial';

export type Display = 'solid' | 'faint';

export interface PartSpec {
  readonly solid?: AnatomyLook;
  readonly faint?: AnatomyLook;
  readonly views: Partial<Record<BodyId, Display>>;
}

const BONE: AnatomyLook = {
  layer: 'solid',
  color: '#f0e2c4',
  shade: '#8a7150',
  glow: 0.3,
  rim: 0.35,
  opacity: 1,
};

const GHOST_BONE: AnatomyLook = {
  layer: 'ghost',
  color: '#efe4cb',
  shade: '#9c8b70',
  glow: 0.45,
  rim: 0.7,
  opacity: 0.2,
  features: ['FAINT'],
};

const GHOST_ORGAN: AnatomyLook = {
  layer: 'ghost',
  color: '#d6a796',
  shade: '#7c5046',
  glow: 0.45,
  rim: 0.7,
  opacity: 0.2,
  features: ['FAINT'],
};

const LUNG: AnatomyLook = {
  layer: 'solid',
  color: '#e6b4b8',
  shade: '#8f5e68',
  glow: 0.38,
  rim: 0.4,
  opacity: 1,
  features: ['SHIFT', 'DENSE'],
  denseColor: '#93465a',
};

const AIRWAY: AnatomyLook = {
  layer: 'solid',
  color: '#93a8ba',
  shade: '#4c5f70',
  glow: 0.3,
  rim: 0.35,
  opacity: 1,
};

const HEART: AnatomyLook = {
  layer: 'solid',
  color: '#b02a36',
  shade: '#4d0b14',
  glow: 0.35,
  rim: 0.3,
  opacity: 1,
};

const SPERMACETI: AnatomyLook = {
  layer: 'wax',
  color: '#f6cf78',
  shade: '#a6732a',
  glow: 0.7,
  rim: 0.2,
  opacity: 0.8,
  features: ['WAX', 'PULSE'],
};

const JUNK: AnatomyLook = {
  layer: 'wax',
  color: '#eee9d8',
  shade: '#a1987f',
  glow: 0.42,
  rim: 0.2,
  opacity: 0.82,
  features: ['WAX', 'LENS', 'PULSE'],
  lens: [4.6, 0.13, 0, 0.9],
};

const LIPS: AnatomyLook = {
  layer: 'solid',
  color: '#5a2630',
  shade: '#1d080c',
  glow: 0.2,
  rim: 0.45,
  opacity: 1,
  features: ['FLASH'],
};

const AIR_SAC: AnatomyLook = {
  layer: 'film',
  color: '#c4dcee',
  shade: '#5a7891',
  glow: 0.35,
  rim: 1,
  opacity: 0.55,
  features: ['FLASH'],
};

const BONES_ONLY = { bones: 'solid' } as const;
const ORGANS_ONLY = { organs: 'solid' } as const;
const CONTEXT = { organs: 'faint' } as const;

export const PART_SPECS: Readonly<Record<string, PartSpec>> = {
  skull: { solid: BONE, faint: GHOST_BONE, views: { bones: 'solid', organs: 'faint' } },
  jaw: { solid: BONE, views: BONES_ONLY },
  spine: { solid: BONE, faint: GHOST_BONE, views: { bones: 'solid', organs: 'faint' } },
  ribs: {
    solid: { ...BONE, features: ['SHIFT'] },
    views: { bones: 'solid', organs: 'solid' },
  },
  shoulderBlades: { solid: BONE, views: BONES_ONLY },
  flipperBones: { solid: BONE, views: BONES_ONLY },
  airway: { solid: AIRWAY, views: ORGANS_ONLY },
  lungs: { solid: LUNG, views: ORGANS_ONLY },
  heart: { solid: HEART, views: ORGANS_ONLY },
  spermacetiOrgan: { solid: SPERMACETI, views: ORGANS_ONLY },
  junk: { solid: JUNK, views: ORGANS_ONLY },
  phonicLips: { solid: LIPS, views: ORGANS_ONLY },
  frontalSac: { solid: AIR_SAC, views: ORGANS_ONLY },
  distalSac: { solid: AIR_SAC, views: ORGANS_ONLY },
  stomachs: { faint: GHOST_ORGAN, views: CONTEXT },
  liver: { faint: GHOST_ORGAN, views: CONTEXT },
  spleen: { faint: GHOST_ORGAN, views: CONTEXT },
  kidneys: { faint: GHOST_ORGAN, views: CONTEXT },
  intestines: { faint: GHOST_ORGAN, views: CONTEXT },
  pancreas: { faint: GHOST_ORGAN, views: CONTEXT },
  gallbladder: { faint: GHOST_ORGAN, views: CONTEXT },
};
