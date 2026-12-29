import { Vector4 } from 'three';
import type { Mesh } from 'three';
import { clamp, lerp } from '@core/math';
import type { PartId } from '../../../ids';
import { liquidGeometry } from '../../geometry/interior';
import { liquidLook } from '../../shaders/inside';
import type { LiquidTones } from '../../shaders/inside';
import { level } from '../context';
import type { Skins } from '../skin';
import type { CutRange } from './opening';

const FINISH = { color: '#ffffff', roughness: 0.12, metalness: 0 } as const;
const EMPTY = 0.002;

export const HYDROGEN_TONES = {
  key: 'hydrogen',
  shallow: '#eafaff',
  deep: '#8fd4ee',
  clear: 0.16,
} as const satisfies LiquidTones;

export const OXYGEN_TONES = {
  key: 'oxygen',
  shallow: '#9cc4ff',
  deep: '#2f62d8',
  clear: 0.34,
} as const satisfies LiquidTones;

export interface TankPlan {
  readonly part: PartId;
  readonly tones: LiquidTones;
  readonly radius: number;
  readonly span: readonly [bottom: number, top: number];
  readonly dome: number;
  readonly range: CutRange;
}

export interface Liquid {
  readonly mesh: Mesh;
  fill(share: number, shown: boolean): void;
}

function reachAt(height: number, { span: [bottom, top], dome }: TankPlan): number {
  const from = clamp((height - bottom) / dome, 0, 1);
  const to = clamp((top - height) / dome, 0, 1);
  const flat = 1 - Math.min(from, to);
  return Math.sqrt(Math.max(0, 1 - flat * flat));
}

export function buildLiquid(skins: Skins, plan: TankPlan): Liquid {
  const { part, tones, radius, span, dome, range } = plan;
  const uLevel = level(span[1]);
  const uReach = level(0);
  const uTank = { value: new Vector4(radius, span[0], span[1], dome) };
  const look = liquidLook(tones, { uTank, uLevel, uReach });
  const mesh = skins.mesh(part, liquidGeometry(radius, span, range), { ...FINISH }, look);
  return {
    mesh,
    fill(share, shown) {
      const height = lerp(span[0], span[1], clamp(share, 0, 1));
      uLevel.value = height;
      uReach.value = reachAt(height, plan);
      mesh.visible = shown && share > EMPTY;
    },
  };
}
