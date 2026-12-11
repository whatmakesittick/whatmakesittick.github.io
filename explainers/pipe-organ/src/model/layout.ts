import type { Extent, RegionSpec } from '@core/scene/regions';
import { STOP_IDS } from '../ids';
import type { RegionId, StopId } from '../ids';
import { NOTE_RANGE, noteHz, noteName, principalDiameter } from './scale';

export const FLOOR_Y = 0;
export const WALL_Z = -0.8;

export const KEYBOARD = {
  whiteWidthM: 0.0235,
  topY: 0.75,
  pivotZ: 0.4,
  jointZ: 0.62,
  frontZ: 0.68,
} as const;

export const DRAWKNOBS = {
  x: 0.52,
  y: [0.82, 0.98] as Extent,
  z: 0.62,
  travelM: 0.05,
} as const;

export const DRAWKNOB_SIDES: Readonly<Record<'left' | 'right', readonly StopId[]>> = {
  left: STOP_IDS.slice(0, 3),
  right: STOP_IDS.slice(3),
};

export const TRACKER_Z = KEYBOARD.jointZ;
export const ROLLERBOARD = { z: 0.58, y: [1.05, 1.4] as Extent } as const;

export const CHEST = {
  z: [-0.4, 0.68] as Extent,
  palletBoxY: [1.5, 1.62] as Extent,
  channelY: [1.62, 1.7] as Extent,
  topBoardsY: [1.7, 1.75] as Extent,
} as const;

export const CHEST_TOP_Y = CHEST.topBoardsY[1];
export const PALLET = { hingeZ: 0.31, frontZ: 0.63, pullDownY: CHEST.palletBoxY[0] } as const;

export const CASE = { halfWidthM: 2.4, lowerFrontZ: 0.55, backZ: -0.45, topY: 4.9 } as const;

export const RANK_Z: Readonly<Record<StopId, number>> = {
  principal8: 0.47,
  octave4: 0.32,
  fifteenth2: 0.2,
  mixture: 0.08,
  gedackt8: -0.1,
  trumpet8: -0.26,
};

export const MIXTURE_Z: readonly number[] = [0.11, 0.08, 0.05];

export function pipeZ(stop: StopId, rank: number): number {
  return stop === 'mixture' ? MIXTURE_Z[rank] : RANK_Z[stop];
}

export const RESERVOIR = {
  centre: [1.3, 0.35, -0.05],
  widthM: 1,
  depthM: 0.6,
  riseM: 0.12,
} as const;

export const BLOWER = { centre: [2.55, 0.22, -0.05], size: [0.36, 0.44, 0.4] } as const;

export const TRUNK_END_X = 2.1;

export const MOUTH_MODEL = { centre: [-3.3, 1.45, 0.4], heightM: 1.2 } as const;

export const BENCH = {
  tableY: 0.6,
  z: 0.4,
  x: { principal8: 3.2, gedackt8: 3.55, trumpet8: 3.9 },
} as const;

const SLOT_DIAMETERS = 1.2;
const SLOT_GAP_M = 0.01;
const MIN_SLOT_M = 0.03;

export function slotWidth(note: number): number {
  const width = SLOT_DIAMETERS * principalDiameter(noteHz(note)) + SLOT_GAP_M;
  return Math.max(width, MIN_SLOT_M);
}

export const KEY_NOTES: readonly number[] = Array.from(
  { length: NOTE_RANGE.max - NOTE_RANGE.min + 1 },
  (_, index) => NOTE_RANGE.min + index,
);

export const ROW_WIDTH_M = KEY_NOTES.reduce((sum, note) => sum + slotWidth(note), 0);

const PIPE_X: readonly number[] = KEY_NOTES.reduce<number[]>((centres, note, index) => {
  const left = index === 0 ? -ROW_WIDTH_M / 2 : centres[index - 1] + slotWidth(note - 1) / 2;
  return [...centres, left + slotWidth(note) / 2];
}, []);

export function pipeX(note: number): number {
  return PIPE_X[note - NOTE_RANGE.min];
}

export function isBlack(note: number): boolean {
  return noteName(note).name.endsWith('Sharp');
}

const WHITE_NOTES = KEY_NOTES.filter((note) => !isBlack(note));

export function keyX(note: number): number {
  const whitesBelow = WHITE_NOTES.filter((white) => white < note).length;
  const slot = isBlack(note) ? whitesBelow - 0.5 : whitesBelow;
  return (slot - (WHITE_NOTES.length - 1) / 2) * KEYBOARD.whiteWidthM;
}

const ACTION_PAD_M = 0.2;
const CHEST_HALF_M = 0.05;

const FIXED_REGIONS: Readonly<Record<Exclude<RegionId, 'action' | 'chest'>, RegionSpec>> = {
  organ: { x: [-2.4, 2.8], y: [0, CASE.topY], z: [-0.5, 0.75] },
  wind: { x: [0.7, 2.8], y: [0, 1.85], z: [-0.4, 0.5] },
  mouth: { x: [-3.75, -2.85], y: [0.85, 2.05], z: [0.2, 0.6] },
  bench: { x: [3, 4.1], y: [0.5, 3.6], z: [0.2, 0.6] },
};

function actionRegion(note: number): RegionSpec {
  const ends = [keyX(note), pipeX(note)];
  return {
    x: [Math.min(...ends) - ACTION_PAD_M, Math.max(...ends) + ACTION_PAD_M],
    y: [0.68, CHEST_TOP_Y],
    z: [0.3, 0.7],
  };
}

function chestRegion(note: number): RegionSpec {
  return {
    x: [pipeX(note) - CHEST_HALF_M, pipeX(note) + CHEST_HALF_M],
    y: [1.45, 2.9],
    z: [-0.4, 0.7],
  };
}

export function regionBox(id: RegionId, note: number): RegionSpec {
  if (id === 'action') return actionRegion(note);
  if (id === 'chest') return chestRegion(note);
  return FIXED_REGIONS[id];
}
