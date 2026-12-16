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
  thrustPower: 0.4,
  split: 0.3,
  tailShare: 0.45,
  splitWidth: 0.7,
  mergeFrom: [5, 13],
  sweep: 1.4,
  methaneCore: 0.62,
  anchorShare: 1 / 3,
  timeWrap: 120,
  segments: { coreRadial: 12, coreLength: 28, envelopeRadial: 96, envelopeLength: 44 },
} as const;

export const GLOW = {
  perMetre: 0.035,
  min: 2,
  max: 40,
  drop: 3,
  afterSize: 1.8,
  near: 60,
  far: 600,
  halo: 0.9,
  haloGain: 0.3,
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

export const AFTERGLOW = { seconds: 2.4, power: 1.6, scan: 0.02 } as const;

export const IGNITION = { rise: 0.08, decay: 0.7, light: 2.5 } as const;

export const FROST = {
  count: 36,
  life: [0.5, 1.1],
  block: 5.2,
  spread: [1.2, 4.5],
  drop: 2.2,
  size: [1, 4.5],
  alpha: 0.6,
  tone: '#eef1f2',
} as const;

export const VAPOUR = {
  soundAt: [288.15, 0.0065, 11000, 20.05],
  transonic: [1.04, 0.2],
  humid: [3500, 15000, 0.6],
  pressure: [15, 90],
  air: [1.225, 8500],
  gain: 1.5,
  streakShare: 0.4,
  shown: 0.02,
  collar: { radius: 4.7, flare: 3.2, length: 22, base: 1, radial: 32, rings: 6 },
  streak: { length: 46, width: 1.4, segments: 10 },
  fins: [
    [0, 64, 8.7],
    [0, 64, -8.7],
    [8.7, 64, 0],
  ],
  tone: '#f2f4f6',
} as const;

export const DUST = {
  reach: 200,
  jetEngines: 3,
  lagStep: 0.75,
  lags: 14,
  shown: 0.01,
  faint: 0.002,
  nearPower: 0.6,
  ceiling: 58,
  fallRun: 16,
  sizeFloor: 0.6,
  windZ: -1,
  warmFade: 20,
  warmGain: 2.2,
  lightShare: LIGHT_SCHEME ? 1.15 : 0.85,
  kinds: [
    {
      count: 130,
      life: [4, 8],
      start: 4,
      reach: 70,
      rate: 0.45,
      rise: 1.2,
      lift: 0.42,
      size: [6, 24],
      alpha: 1,
      wind: 2.2,
      tone: '#bab3a7',
    },
    {
      count: 70,
      life: [5, 9],
      start: 3,
      reach: 50,
      rate: 0.35,
      rise: 2.6,
      lift: 0.45,
      size: [12, 42],
      alpha: 0.65,
      wind: 3.5,
      tone: '#e9e4dc',
    },
  ],
} as const;

export const SHEET = {
  minRadius: 5,
  maxRadius: 22,
  deckShare: 0.8,
  growth: 0.4,
  gain: 0.6,
  height: 0.2,
  ramp: 12,
  lift: 0.4,
  segments: 56,
  profile: [
    [0.05, 0.01],
    [0.3, 0.03],
    [0.55, 0.06],
    [0.78, 0.11],
    [0.93, 0.2],
    [1, 0.32],
  ],
} as const;

export const LIGHTS = {
  plume: {
    intensity: 2200,
    distance: 600,
    decay: 2,
    drop: 5,
    power: 0.6,
    nearGap: [8, 40],
    nearShare: 0.55,
    side: 9,
    after: 0.2,
  },
  impact: { intensity: 520, distance: 260, decay: 1.7, rise: 6 },
} as const;

export const WORLD_LIGHT = { tone: '#ff8a3c', root: 2.6, tip: 0.8, splash: 4.5, lift: 5 } as const;

export const FLAME_COLOURS = {
  throat: '#f6f3ff',
  core: '#a99cff',
  tail: '#ffa478',
  pink: '#ff7f6a',
  hot: '#ffd08a',
  ember: '#ff4a12',
  methane: '#8ea2ff',
} as const;

export const RENDER_ORDER = { dust: 1, sheet: 2, flame: 3, glow: 4 } as const;
