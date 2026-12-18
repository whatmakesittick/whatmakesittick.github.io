import { DoubleSide } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { SoilId } from '../../../ids';
import { FINISH } from '../../finishes';

const BASE = '#ffffff';

export const WORLD_FINISH = {
  cut: { ...FINISH.cutFace, color: BASE },
  cap: { ...FINISH.cutFace, color: BASE },
  surface: { ...FINISH.crust, color: BASE },
  water: { ...FINISH.riverSurface, color: BASE },
  shaft: { ...FINISH.shaftConcrete, side: DoubleSide },
  ship: { ...FINISH.hullPaint, color: BASE, vertexColors: true },
  town: { ...FINISH.shaftConcrete, color: BASE, vertexColors: true },
} as const satisfies Record<string, MaterialFinish>;

interface GroundLook {
  readonly crust: string;
  readonly silt: string;
  readonly lens: string;
  readonly shell: string;
  readonly grass: string;
  readonly hay: string;
  readonly riverTop: string;
  readonly riverDeep: string;
  readonly soil: Readonly<Record<SoilId, string>>;
  readonly diagram: number;
  readonly dim: number;
  readonly lamp: number;
}

const LOOKS: Readonly<Record<Scheme, GroundLook>> = {
  dark: {
    crust: '#6f5944',
    silt: '#6d6c62',
    lens: '#85816f',
    shell: '#e4dccb',
    grass: '#4d6a3b',
    hay: '#7c7a4e',
    riverTop: '#53758d',
    riverDeep: '#1b3040',
    soil: { sand: '#958b72', silt: '#5c6058', clay: '#776656' },
    diagram: 0.8,
    dim: 0.75,
    lamp: 0.75,
  },
  light: {
    crust: '#b49c80',
    silt: '#b5b49c',
    lens: '#ccc4ae',
    shell: '#f4efe4',
    grass: '#7fa067',
    hay: '#b5b07c',
    riverTop: '#6c9dc4',
    riverDeep: '#33658f',
    soil: { sand: '#dbd0b4', silt: '#a9ada3', clay: '#bba893' },
    diagram: 0.22,
    dim: 0.3,
    lamp: 0.3,
  },
};

export const GROUND_LOOK = LOOKS[activeScheme()];
export const SOIL_GRAIN: Readonly<Record<SoilId, number>> = { sand: 1, silt: 0.35, clay: 0 };
