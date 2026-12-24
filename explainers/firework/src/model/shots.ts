import type { AirId, AreaShape, BeatId, CameraView, CutKind, PresetId, SetId } from '../ids';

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
  pattern: { ...FROM_THE_SHORE, ...burstSeenFrom('pair') },
};

const BURNING_BEATS: readonly BeatId[] = ['open', 'change', 'fade'];
const FAR_VIEWS: readonly CameraView[] = ['shore', 'sky', 'skyWide'];
const CLOSE_SETS: Partial<Record<CameraView, SetId>> = { bench: 'bench', tube: 'tube' };

export function viewFor(preset: PresetId, beat: BeatId, air: AirId): CameraView {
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
