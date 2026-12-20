export const GAIT_CURVE_KEYS = [
  'pelvisTilt',
  'pelvisObliquity',
  'pelvisRotation',
  'hipFlex',
  'hipAdd',
  'hipRot',
  'kneeFlex',
  'ankleDorsi',
] as const;

export type GaitCurveKey = (typeof GAIT_CURVE_KEYS)[number];

export interface FourierFit {
  readonly a0: number;
  readonly cos: readonly number[];
  readonly sin: readonly number[];
}

export interface GaitData {
  readonly speedMps: number;
  readonly subjects: number;
  readonly strideSeconds: number;
  readonly stanceShare: number;
  readonly curves: Readonly<Record<GaitCurveKey, FourierFit>>;
}

export const ATTRIBUTION =
  'Walking kinematics: Fukuchi CA, Fukuchi RK, Duarte M (2018), A public dataset of overground and treadmill walking kinematics and kinetics in healthy individuals, PeerJ 6:e4640, doi:10.7717/peerj.4640; data doi:10.6084/m9.figshare.5722711, CC BY 4.0. Averaged and refitted for display.';

export const SOURCE_SHA256 = '4939654308739a5ac020705869f599cca39ad7bb98628fbe43d5b59ec194774d';

export const GAIT_DATA: GaitData = {
  speedMps: 0.55,
  subjects: 24,
  strideSeconds: 1.532,
  stanceShare: 0.656,
  curves: {
    pelvisTilt: {
      a0: 10.666,
      cos: [-0.013, 0.782, 0.011, -0.081, 0.004, 0.018],
      sin: [-0.001, 0.25, -0.005, -0.122, -0.005, 0.023],
    },
    pelvisObliquity: {
      a0: 0.008,
      cos: [1.921, -0.006, -0.608, -0.014, -0.096, -0.015],
      sin: [2.191, 0.016, -0.013, 0.002, 0.12, -0.002],
    },
    pelvisRotation: {
      a0: -0.001,
      cos: [-1.344, -0.007, 0.377, 0.026, 0.19, 0.011],
      sin: [3.962, 0.015, 0.087, 0.003, 0.191, 0.022],
    },
    hipFlex: {
      a0: 13.254,
      cos: [14.495, -0.941, -0.584, 0.192, -0.253, 0.028],
      sin: [-3.154, -3.271, 1.205, -0.116, 0.001, 0.103],
    },
    hipAdd: {
      a0: 0.248,
      cos: [0.631, 0.532, -1.071, -0.167, -0.042, -0.044],
      sin: [3.843, -0.528, -0.328, 0.19, 0.083, -0.077],
    },
    hipRot: {
      a0: -4.485,
      cos: [1.889, -0.075, -0.397, -0.071, -0.078, -0.007],
      sin: [-0.14, -0.291, 0.149, 0.158, 0.14, 0.082],
    },
    kneeFlex: {
      a0: 15.458,
      cos: [0.744, -12.554, -1.385, 0.647, -0.539, 0.099],
      sin: [-19.218, -0.017, 5.297, 0.666, 0.358, 0.475],
    },
    ankleDorsi: {
      a0: 4.526,
      cos: [-5.534, 1.118, -2.982, 0.015, 0.757, 0.074],
      sin: [1.224, -3.121, -1.389, 1.28, -0.412, -0.235],
    },
  },
};
