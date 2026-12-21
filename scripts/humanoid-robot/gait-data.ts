import { readFileSync, writeFileSync } from 'node:fs';

const GAIT_CURVE_KEYS = [
  'pelvisTilt',
  'pelvisObliquity',
  'pelvisRotation',
  'hipFlex',
  'hipAdd',
  'hipRot',
  'kneeFlex',
  'ankleDorsi',
] as const;
const ANGLE_DECIMALS = 3;
const SPEED_DECIMALS = 2;
const TIMING_DECIMALS = 3;
const HARMONICS = 6;
const SHA256_PATTERN = /^[0-9a-f]{64}$/;

interface Fourier {
  a0: number;
  cos: number[];
  sin: number[];
  maxFitErr: number;
}

interface Source {
  meta: { attribution: string; sourceSha256: string };
  subjects: number;
  speedMps: number;
  strideSeconds: number;
  stanceShare: number;
  curves: Record<string, { fourier: Fourier }>;
}

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function roundedFit(fit: Fourier) {
  if (fit.cos.length !== HARMONICS || fit.sin.length !== HARMONICS) {
    throw new Error(`expected ${HARMONICS} harmonics`);
  }
  return {
    a0: round(fit.a0, ANGLE_DECIMALS),
    cos: fit.cos.map((value) => round(value, ANGLE_DECIMALS)),
    sin: fit.sin.map((value) => round(value, ANGLE_DECIMALS)),
  };
}

function gaitData(data: Source) {
  return {
    speedMps: round(data.speedMps, SPEED_DECIMALS),
    subjects: data.subjects,
    strideSeconds: round(data.strideSeconds, TIMING_DECIMALS),
    stanceShare: round(data.stanceShare, TIMING_DECIMALS),
    curves: Object.fromEntries(
      GAIT_CURVE_KEYS.map((key) => [key, roundedFit(data.curves[key].fourier)]),
    ),
  };
}

function main(): void {
  const [source, target] = process.argv.slice(2);
  if (!source || !target) throw new Error('usage: gait-data.ts <gait.json> <gaitData.ts>');
  const data = JSON.parse(readFileSync(source, 'utf8')) as Source;
  if (!SHA256_PATTERN.test(data.meta.sourceSha256)) throw new Error('missing source sha256');
  const body = `export const GAIT_CURVE_KEYS = ${JSON.stringify(GAIT_CURVE_KEYS)} as const;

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

export const ATTRIBUTION = ${JSON.stringify(data.meta.attribution)};

export const SOURCE_SHA256 = '${data.meta.sourceSha256}';

export const GAIT_DATA: GaitData = ${JSON.stringify(gaitData(data))};
`;
  writeFileSync(target, body);
}

main();
