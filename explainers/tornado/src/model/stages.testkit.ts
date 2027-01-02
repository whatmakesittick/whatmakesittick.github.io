import { framingSlopes, lensSlope } from '@core/scene/lens';
import type { FramingSlopes, ViewportSize } from '@core/scene/lens';
import type { AssemblyState, CameraView, LandAt, TornadoInputs } from '../ids';
import { OPENING, assemblyStateOf } from './assemblyState';
import { REST_UNITS, unitOf } from './clock';
import { landCeilingM } from './layout';
import { CAMERA } from './pose';

const PHONE_SAFE = { top: 0, right: 112, bottom: 95, left: 0 } as const;
const WIDE_SAFE = { top: 0, right: 231, bottom: 145, left: 0 } as const;

export const PHONE_PAGE: ViewportSize = { width: 390, height: 331, safe: PHONE_SAFE };
export const TALL_PHONE_PAGE: ViewportSize = { width: 390, height: 421, safe: PHONE_SAFE };
export const PHONE_EXPANDED: ViewportSize = { width: 390, height: 844, safe: PHONE_SAFE };
export const LAPTOP: ViewportSize = { width: 741, height: 720, safe: WIDE_SAFE };
export const DESKTOP: ViewportSize = { width: 834, height: 900, safe: WIDE_SAFE };
export const SCREEN: ViewportSize = { width: 1440, height: 900, safe: WIDE_SAFE };

export const EVERY_STAGE = [
  ['a phone', PHONE_PAGE],
  ['a tall phone', TALL_PHONE_PAGE],
  ['an expanded phone', PHONE_EXPANDED],
  ['a laptop', LAPTOP],
  ['a desktop', DESKTOP],
  ['a full screen', SCREEN],
] as const;

export function slopesOf(size: ViewportSize): FramingSlopes {
  return framingSlopes(size, lensSlope(CAMERA.fov));
}

const SETUPS: Readonly<Record<CameraView, Partial<TornadoInputs>>> = {
  whole: { preset: 'storm' },
  ring: { preset: 'spin', ringM: 600, view: { ...OPENING.view, clouds: false, air: true } },
  funnel: { preset: 'funnel', view: { ...OPENING.view, air: true } },
  inside: { preset: 'inside', stand: 'inside' },
  beside: { preset: 'inside', stand: 'outside', swirl: 85 },
  giant: { preset: 'inside', stand: 'compare', record: 'elReno' },
  house: { preset: 'house' },
  rope: { preset: 'end' },
  radar: { preset: 'radar' },
};

export function seenIn(view: CameraView, change: Partial<TornadoInputs> = {}): AssemblyState {
  const inputs = { ...OPENING, ...SETUPS[view], ...change };
  const unit = view === 'rope' ? unitOf('rope') : REST_UNITS[inputs.preset];
  return assemblyStateOf(inputs, unit);
}

const HILL = { x: 2100, z: 1700 } as const;

export const LANDS: readonly (readonly [string, LandAt])[] = [
  ['flat land', () => 0],
  ['the highest land allowed', landCeilingM],
  [
    'rolling land',
    (x, z) => (landCeilingM(x, z) * (Math.sin(x / HILL.x) + Math.cos(z / HILL.z))) / 2,
  ],
];
