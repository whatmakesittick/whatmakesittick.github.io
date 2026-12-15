export const JACKET = {
  hemAboveCrotchM: 0.06,
  hideInsideM: 0.05,
  headRampM: 1,
  sleeveBeyondWristM: 0,
  collarFrontY: 1.53,
  collarBackY: 1.6,
  collarFrontM: 0.04,
  collarBaseY: 1.43,
  collarBlendM: 0.03,
  collarRadiusM: 0.078,
  armpitBelowShoulderM: 0.1,
  bodyM: 0.02,
  sleeveM: 0.016,
  cuffM: 0.026,
  cuffFlareM: 0.08,
  hemFlareM: 0.015,
  hemFlareReachM: 0.12,
  hangBlendM: 0.08,
  minClearM: 0.012,
  relax: 0.5,
  relaxPasses: 4,
  weightPasses: 8,
  foldM: 0.0045,
  elbowReachM: 0.1,
  elbowWaveM: 0.07,
  waistFromM: 0.06,
  waistToM: 0.17,
  waistWaveM: 0.07,
  waistTilt: 0.025,
  waistTurns: 2,
  waistBack: 0.25,
  rimM: 0.006,
  facingM: 0.025,
  zipHalfM: 0.0045,
  bandM: 0.04,
  seamM: 0.0018,
  seamShareM: 0.08,
  sideSeamFromX: 0.1,
} as const;

export const TROUSERS = { waistY: 1.02, hemAboveAnkleM: 0.085 } as const;

export const GLOVES = { cuffM: 0.075, bandM: 0.014 } as const;

export const LIFT = {
  trousers: 0.019,
  trouserHem: 0.03,
  trouserHemReachM: 0.12,
  hemCarryM: 0.05,
  glove: 0.004,
  cuff: 0.024,
  liner: 0.002,
  edgeM: 0.004,
} as const;

export const SMOOTH = { trousers: 0.7 } as const;

export const TAPER = {
  crotchReachM: 0.09,
  crotchFloor: 0.25,
  kneeReachM: 0.09,
  kneeFloor: 0.3,
} as const;

export const FOLDS = {
  kneeReachM: 0.13,
  kneeWaveM: 0.05,
  kneeBack: 1.6,
  hemReachM: 0.14,
  hemWaveM: 0.04,
  twist: 0.9,
  wobble: 1.3,
  wobbleRate: 0.37,
  wobbleTurn: 2.1,
  patchy: 0.35,
  patchTurn: 3,
  patchRate: 0.21,
} as const;
