export const JACKET = {
  hemFrontAboveCrotchM: 0.075,
  hemBackAboveCrotchM: 0.04,
  sleeveBeyondWristM: 0.012,
  collarFrontY: 1.5,
  collarBackY: 1.555,
  zipHalfM: 0.0045,
  zipFromY: 0.86,
} as const;

export const TROUSERS = { waistY: 1.02, hemAboveAnkleM: 0.085 } as const;

export const GLOVES = { cuffM: 0.075, bandM: 0.014 } as const;

export const LIFT = {
  jacket: 0.02,
  sleeve: 0.015,
  collar: 0.016,
  jacketHem: 0.006,
  jacketHemReachM: 0.07,
  trousers: 0.019,
  trouserHem: 0.03,
  trouserHemReachM: 0.12,
  hemCarryM: 0.05,
  glove: 0.004,
  cuff: 0.024,
  cuffSleeve: 0.009,
  liner: 0.002,
  edgeM: 0.004,
} as const;

export const SMOOTH = { jacket: 0.9, sleeve: 0.55, collar: 0.5, trousers: 0.7 } as const;

export const TAPER = {
  crotchReachM: 0.09,
  crotchFloor: 0.25,
  kneeReachM: 0.09,
  kneeFloor: 0.3,
  armpitReachM: 0.07,
  armpitFloor: 0.35,
  elbowReachM: 0.07,
  elbowFloor: 0.5,
} as const;

export const FOLDS = {
  kneeReachM: 0.13,
  kneeWaveM: 0.05,
  kneeBack: 1.6,
  hemReachM: 0.14,
  hemWaveM: 0.04,
  elbowReachM: 0.11,
  elbowWaveM: 0.045,
  cuffReachM: 0.09,
  cuffWaveM: 0.035,
  twist: 0.9,
  wobble: 1.3,
  wobbleRate: 0.37,
  wobbleTurn: 2.1,
  patchy: 0.35,
  patchTurn: 3,
  patchRate: 0.21,
} as const;
