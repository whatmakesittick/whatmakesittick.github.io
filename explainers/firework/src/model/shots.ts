import type { AirId, AreaShape, BeatId, CameraView, CutKind, PresetId, SetId } from '../ids';
import { beatAt } from './phases';

export type ShotPlan = Readonly<Record<BeatId, CameraView>>;

export interface FreeArea {
  horizontal: number;
  vertical: number;
}

const FROM_THE_SHORE = {
  packed: 'bench',
  launch: 'tube',
  climb: 'shore',
  crack: 'shore',
} as const satisfies Partial<ShotPlan>;

const BESIDE_THE_SHELL = {
  packed: 'bench',
  launch: 'tube',
  climb: 'ride',
  crack: 'ride',
} as const satisfies Partial<ShotPlan>;

function burstSeenFrom(view: CameraView): Pick<ShotPlan, 'open' | 'change' | 'fade'> {
  return { open: view, change: view, fade: view };
}

export const SHOT_PLANS: Readonly<Record<PresetId, ShotPlan>> = {
  box: { ...FROM_THE_SHORE, ...burstSeenFrom('sky') },
  launch: { ...FROM_THE_SHORE, ...burstSeenFrom('sky') },
  fuse: { ...BESIDE_THE_SHELL, ...burstSeenFrom('shore') },
  round: { ...BESIDE_THE_SHELL, ...burstSeenFrom('sky') },
  star: { ...FROM_THE_SHORE, ...burstSeenFrom('starPair') },
  pattern: { ...BESIDE_THE_SHELL, ...burstSeenFrom('pair') },
};

const STARS_LEAVE_THE_CLOSE_UP: Partial<Record<PresetId, number>> = { pattern: 19.8 };
const BURNING_BEATS: readonly BeatId[] = ['open', 'change', 'fade'];
const FAR_VIEWS: readonly CameraView[] = ['shore', 'sky', 'skyWide', 'pair'];
const CLOSE_SETS: Partial<Record<CameraView, SetId>> = { bench: 'bench', tube: 'tube' };

function shotBeat(preset: PresetId, phase: number): BeatId {
  const beat = beatAt(phase);
  const starsLeave = STARS_LEAVE_THE_CLOSE_UP[preset] ?? Infinity;
  return beat === 'crack' && phase >= starsLeave ? 'open' : beat;
}

export function viewFor(preset: PresetId, phase: number, air: AirId): CameraView {
  const beat = shotBeat(preset, phase);
  if (air === 'off' && BURNING_BEATS.includes(beat)) return 'skyWide';
  return SHOT_PLANS[preset][beat];
}

export function setOf(view: CameraView): SetId {
  return CLOSE_SETS[view] ?? 'sky';
}

export function cutBetween(from: CameraView, to: CameraView): CutKind {
  if (from === to) return 'stay';
  return FAR_VIEWS.includes(from) && FAR_VIEWS.includes(to) ? 'glide' : 'curtain';
}

export function areaShape({ horizontal, vertical }: FreeArea): AreaShape {
  return horizontal >= vertical ? 'wide' : 'tall';
}
