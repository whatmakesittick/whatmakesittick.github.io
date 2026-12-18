import { SPINNER_RADIUS_M } from '../../../model/scale';

export const LOOK = {
  blurFrom: 320,
  blurTo: 520,
  visualRpmCap: 130,
  visualRpmScale: 450,
  spinUpRpm: 200,
  smearShort: 0.1,
  smearLong: 0.7,
  smearResidual: 0.45,
  stopSeconds: 0.9,
  featherSeconds: 1.2,
  settle: 0.002,
  stationOffset: 0.37,
  parkedPitch: 62,
  parkedRpm: 160,
} as const;

export const DISC_TONE = {
  dark: { sheen: '#8a92a0', lift: 0.26, ring: 0.3 },
  light: { sheen: '#d2dbe4', lift: 0.04, ring: 0.1 },
} as const;

export const BLADE = {
  cuffFrom: 0.1,
  cuffTo: 0.3,
  cuffRadius: 0.036,
  blendTo: 0.38,
  rootChord: 0.2,
  widest: 0.45,
  widestChord: 0.24,
  tipChord: 0.1,
  roundFrom: 1.36,
  sweep: 0.12,
  sweepFrom: 0.62,
  rootTwist: 30,
  tipTwist: 8,
  twistReference: 0.75,
  rootThickness: 0.13,
  tipThickness: 0.06,
  camber: 0.035,
  pitchAxis: 0.38,
  tipShadeFrom: 1.18,
  tipShadeTo: 1.34,
  tipShade: 0.2,
  edgeFrom: 0.55,
  edgeShade: 0.4,
  edgeColumns: 1,
  spanSteps: 22,
  sectionPoints: 16,
} as const;

export const ROTOR = {
  bandHeight: 0.22,
  discInner: 0.12,
  discSegments: 96,
  hubBack: 0.08,
  spinnerBack: 0.03,
  spinnerSteps: 14,
  spinnerPower: 0.8,
  noseStretch: 0.08,
  lathe: 40,
} as const;

export const TIP_SHAPE = {
  ringBack: 0.2,
  ringRadius: 0.214,
  lipRadius: 0.226,
  widestAt: 0.15,
  tailPower: 2,
  tailRound: 0.62,
  seam: 0.68,
  spinnerRadius: SPINNER_RADIUS_M,
} as const;

export const TAIL_SHAPE = {
  ringBack: 0.16,
  ringRadius: 0.148,
  lipRadius: 0.158,
  widestAt: 0.04,
  tailPower: 2,
  tailRound: 0.62,
  seam: 0.24,
  spinnerRadius: 0.142,
} as const;

export const NACELLE = {
  peak: 0.262,
  peakAt: -0.3,
  waist: 0.228,
  waistAt: -1.0,
  tailRound: 0.75,
  mouthDepth: 0.56,
  mouthPower: 1.1,
  topGap: 0.035,
  topPower: 3,
  liner: 0.012,
  bulkheadAt: -0.45,
  rows: 34,
  columns: 40,
} as const;

export const MOTOR = {
  ringFront: -0.04,
  ringBack: -0.19,
  ringRadius: 0.228,
  spinnerRadius: 0.205,
  cowlBack: -0.25,
  plateRadius: 0.15,
  copperRadius: 0.2,
  copperDepth: 0.06,
} as const;

export const MAST = {
  railZ: 0.05,
  railWidth: 0.024,
  railThickness: 0.02,
  lowRoot: -0.05,
  highRoot: 0.16,
  pinRadius: 0.024,
  bossRadius: 0.04,
} as const;

export const ARM = {
  driveWidth: 0.075,
  driveThickness: 0.018,
  followerWidth: 0.055,
  followerThickness: 0.026,
  drumRadius: 0.045,
  drumFrom: 0.168,
  drumTo: 0.215,
  clevisZ: 0.03,
  boltRadius: 0.009,
} as const;

export const CUTAWAY = {
  skinOpacity: 0.14,
  glow: 1.6,
  idleGlow: 0.18,
  pulseSpeed: 1.6,
  pulseSpacing: 0.55,
  cableRadius: 0.012,
  cableSegments: 6,
  moduleCount: 5,
  inverterLength: 0.16,
  coolerLength: 0.14,
  fins: 14,
} as const;

export const RENDER_ORDER = { blades: 1, discs: 2, glass: 3 } as const;
