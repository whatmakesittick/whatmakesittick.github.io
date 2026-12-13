import { CASE, CHEST, KEYBOARD, ROW_WIDTH_M } from '../model/layout';

export const MM = 0.001;
export const AIR_GROUP = 'air';

export const CHEST_MARGIN_M = 0.05;
export const CHEST_HALF_X = ROW_WIDTH_M / 2 + CHEST_MARGIN_M;
export const CASE_HALF_X = CASE.halfWidthM;

export const KEYS = {
  whiteGapM: 0.0012,
  whiteHeightM: 0.022,
  blackWidthM: 0.0128,
  blackHeightM: 0.024,
  blackRiseM: 0.012,
  blackFrontZ: 0.632,
  bedY: 0.705,
  halfSpanM: 36 * KEYBOARD.whiteWidthM * 0.5,
} as const;

export const ACTION = {
  jointY: KEYBOARD.topY - 0.008,
  rollerY: [1.07, 1.385] as const,
  rodRadiusM: 0.0019,
  playedRodRadiusM: 0.0046,
  armM: 0.044,
  armSizeM: 0.0055,
  trackerM: 0.0028,
  playedTrackerM: 0.0065,
} as const;

export const CHEST_BUILD = {
  boxBackZ: 0.24,
  wallM: 0.014,
  floorM: 0.012,
  barM: 0.006,
  palletThickM: 0.016,
  palletWidthShare: 0.78,
  openingZ: [0.33, 0.63] as const,
  tableY: [CHEST.topBoardsY[0], 1.715] as const,
  sliderY: [1.715, 1.733] as const,
  toeY: [1.733, CHEST.topBoardsY[1]] as const,
  springZ: 0.55,
  pullZ: 0.618,
  sliderHalfDepthM: {
    principal8: 0.062,
    octave4: 0.05,
    fifteenth2: 0.035,
    mixture: 0.048,
    gedackt8: 0.07,
    trumpet8: 0.072,
  },
  sliderEndM: 0.022,
  sliderTravelM: 0.04,
} as const;

export const HOLE = { share: 0.16, minM: 0.005, maxM: 0.014 } as const;

export const EASE_SECONDS = 0.4;
