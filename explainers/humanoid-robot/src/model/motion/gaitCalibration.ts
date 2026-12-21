export interface Calibration {
  readonly scale: number;
  readonly tilt: number;
  readonly knee: number;
}

export const GAIT_CALIBRATION: Calibration = {
  scale: 0.9998923156306775,
  tilt: -0.02553193344623131,
  knee: 0.5503023131538122,
};
