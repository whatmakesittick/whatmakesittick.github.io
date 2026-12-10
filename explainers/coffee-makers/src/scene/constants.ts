export const CUT = {
  openZ: 0.2,
  easeSeconds: 0.45,
  capLift: 0.22,
  edgePx: 0.8,
  edgeMinGapM: 1e-5,
  edgeShade: 0.3,
  glassEdgeLift: 0.7,
  glowColor: [2.4, 1.8, 1.1],
} as const;

export const OPENING = { holdSeconds: 0.5, sweepSeconds: 1.2, maxStepSeconds: 0.25 } as const;

export const DETAIL = { farM: 2.2 } as const;

export const CLOSE_UP = { nearM: 0.15, farM: 1.2, floor: 0.1 } as const;
