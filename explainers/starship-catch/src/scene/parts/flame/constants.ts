import { activeScheme } from '@core/theme';

const LIGHT_SCHEME = activeScheme() === 'light';

export const FLAME = {
  lengthM: 60,
  referenceEngines: 3,
  lengthPower: 0.4,
  coreShare: 0.45,
  coreSpread: 0.035,
  pushSpread: 0.22,
  pushCoreShare: 0.6,
  headShare: 0.03,
  pushHead: 0.25,
  column: { gain: 0.75, head: 0.12, shown: 0.02 },
  bowlAnchor: 8,
  seeThrough: 0.7,
  seeFrom: [0.75, 0.95],
  pushSpeed: [25, 320],
  bendSpeed: 150,
  surfaceMargin: 1.5,
  lit: 0.01,
  envelopeGain: LIGHT_SCHEME ? 1.5 : 1,
  coreGain: LIGHT_SCHEME ? 1.4 : 1,
  cover: 0.7,
  anchorShare: 1 / 3,
  timeWrap: 120,
  segments: { coreRadial: 12, coreLength: 28, envelopeRadial: 36, envelopeLength: 44 },
} as const;

export const GLOW = {
  perMetre: 0.035,
  min: 2,
  max: 40,
  drop: 3,
  afterSize: 1.8,
  near: 60,
  far: 600,
} as const;

export const WISPS = {
  count: 44,
  life: [0.9, 1.7],
  start: [6, -8],
  end: [16, 34],
  size: [3, 12],
  alpha: 0.4,
  shown: 0.05,
  tone: '#8f857b',
} as const;

export const AFTERGLOW = { lags: 4, seconds: 2.2 } as const;

export const DUST = {
  reach: 120,
  jetEngines: 3,
  lagStep: 0.5,
  lags: 9,
  shown: 0.01,
  windZ: -1,
  warmFade: 40,
  warmGain: 1.5,
  lightShare: LIGHT_SCHEME ? 1.15 : 0.85,
  kinds: [
    {
      count: 104,
      life: [2.2, 4],
      start: 3,
      reach: 46,
      rate: 0.85,
      rise: 1.2,
      lift: 0.42,
      size: [3.5, 14],
      alpha: 0.7,
      wind: 2.2,
      tone: '#b39f82',
    },
    {
      count: 48,
      life: [3, 4],
      start: 2,
      reach: 28,
      rate: 0.55,
      rise: 4.5,
      lift: 0.5,
      size: [7, 26],
      alpha: 0.3,
      wind: 4,
      tone: '#e9e4dc',
    },
  ],
} as const;

export const SHEET = {
  minRadius: 5,
  maxRadius: 22,
  deckSpill: 2,
  growth: 0.4,
  gain: 0.9,
  height: 0.2,
  ramp: 12,
  lift: 0.4,
  edgeSoftness: 1.5,
  unclipped: 1e5,
  segments: 56,
  profile: [
    [0.08, 0.02],
    [0.4, 0.05],
    [0.72, 0.14],
    [0.9, 0.38],
    [1, 0.72],
    [0.93, 1],
  ],
} as const;

export const LIGHTS = {
  plume: { intensity: 260, distance: 600, decay: 1.2, drop: 5, power: 0.6 },
  impact: { intensity: 90, distance: 220, decay: 1.2, rise: 4 },
} as const;

export const FLAME_COLOURS = {
  throat: '#f6f3ff',
  core: '#a99cff',
  tail: '#ffa478',
  pink: '#ff7f6a',
  hot: '#ffd08a',
} as const;

export const RENDER_ORDER = { dust: 1, sheet: 2, flame: 3, glow: 4 } as const;
