import type { ViewportSize } from '@core/scene/lens';
import type { LabelPolicy } from '@core/scene/presetBinder';
import { PART_IDS } from '../ids';
import type { AreaShape, AssemblyState, CameraView, PartId } from '../ids';
import { isFlat, isLinedWithStars } from '../model/packing';
import { CLIMB_FROM } from '../model/phases';

type Shows = (view: CameraView, state: AssemblyState) => boolean;

const LIFT_CHARGE_GONE = 6.3;
const TRAILS_FROM_S = 0.2;
const CURTAIN_CLOSES_LABELS = 0.05;
const COLOUR_TURNED = 0.5;
const SMALL_AREA_PX = 400;
const NAME_LEAVES_SMALL_SKY = 22.8;

const BURST_VIEWS: readonly CameraView[] = ['shore', 'sky', 'skyWide', 'pair', 'starPair'];
const TRAIL_VIEWS: readonly CameraView[] = ['shore', 'sky', 'pair', 'starPair'];
const BESIDE_THE_STAR: readonly PartId[] = ['secondColour', 'burnFront'];
const BESIDE_THE_PATTERN: readonly PartId[] = ['stars', 'sheet'];
const WITH_INNER_BALL: readonly AssemblyState['packing'][] = ['double', 'ring'];

const shellInPicture: Shows = (view, { reading }) =>
  view === 'bench' || (view === 'ride' && reading.shell.whole);

const insideTheShell: Shows = (view, state) => state.view.cut && shellInPicture(view, state);

const starsAlight: Shows = (_view, { reading }) =>
  reading.beat === 'open' || reading.beat === 'change' || reading.beat === 'fade';

const inStarPair: Shows = (view) => view === 'starPair';

const IN_PICTURE: Readonly<Record<PartId, Shows>> = {
  casing: insideTheShell,
  stars: (view, state) =>
    insideTheShell(view, state) || (BURST_VIEWS.includes(view) && starsAlight(view, state)),
  innerStars: (view, state) =>
    WITH_INNER_BALL.includes(state.packing) && insideTheShell(view, state),
  burstCharge: insideTheShell,
  sheet: (view, state) => isFlat(state.packing) && insideTheShell(view, state),
  fuse: (view, state) => state.view.cut && (view === 'tube' || shellInPicture(view, state)),
  ember: (view, { view: { cut }, reading }) =>
    cut && reading.shell.lit && (view === 'tube' || view === 'ride'),
  shell: (view, state) =>
    view === 'tube' ||
    (view === 'ride' && !state.view.cut && state.reading.shell.whole) ||
    (view === 'shore' && state.reading.beat === 'climb'),
  tube: (view) => view === 'tube',
  liftCharge: (view, { phase }) => view === 'tube' && phase < LIFT_CHARGE_GONE,
  gas: (view, { phase }) => view === 'tube' && phase >= LIFT_CHARGE_GONE && phase < CLIMB_FROM,
  trail: (view, { reading }) =>
    TRAIL_VIEWS.includes(view) &&
    (reading.burstAge ?? 0) >= TRAILS_FROM_S &&
    reading.beat !== 'fade',
  firstColour: (view, state) =>
    inStarPair(view, state) && state.reading.burst.changed < COLOUR_TURNED,
  secondColour: inStarPair,
  burnFront: (view, state) =>
    inStarPair(view, state) &&
    state.reading.burstAge !== null &&
    state.reading.burst.radiusShare > 0,
};

export interface Picture {
  view: CameraView;
  state: AssemblyState;
  shape: AreaShape;
  small: boolean;
}

export interface ShownPicture extends Picture {
  closed: number;
}

export function isSmall({ width, height, safe }: ViewportSize): boolean {
  const across = width - safe.left - safe.right;
  const down = height - safe.top - safe.bottom;
  return Math.min(across, down) <= SMALL_AREA_PX;
}

export function showsPatternUpClose({ view, state }: Picture): boolean {
  return state.preset === 'pattern' && view === 'ride' && insideTheShell(view, state);
}

function hasRoom(id: PartId, picture: Picture): boolean {
  const { view, state, shape, small } = picture;
  if (view === 'starPair') return shape === 'tall' || BESIDE_THE_STAR.includes(id);
  if (small && view === 'pair') return state.phase < NAME_LEAVES_SMALL_SKY;
  if (id === 'burstCharge' && small && view === 'ride') return false;
  if (!showsPatternUpClose(picture)) return true;
  if (small) return BESIDE_THE_PATTERN.includes(id);
  return id !== 'burstCharge' || !isLinedWithStars(state.packing);
}

export function partsInPicture(picture: Picture): readonly PartId[] {
  const { view, state } = picture;
  return PART_IDS.filter((id) => IN_PICTURE[id](view, state) && hasRoom(id, picture));
}

function only(ids: ReadonlySet<string>, present: readonly string[]): ReadonlySet<string> {
  return new Set(present.filter((id) => ids.has(id)));
}

export class PresentLabels implements LabelPolicy {
  private readonly policy: LabelPolicy;
  private wanted: ReadonlySet<string> = new Set();
  private pinned: ReadonlySet<string> = new Set();
  private present: readonly PartId[] = [];

  constructor(policy: LabelPolicy) {
    this.policy = policy;
  }

  setWanted(wanted: ReadonlySet<string>, pinned: ReadonlySet<string>): void {
    this.wanted = wanted;
    this.pinned = pinned;
    this.apply();
  }

  refresh(shown: ShownPicture | null): void {
    const open = shown !== null && shown.closed <= CURTAIN_CLOSES_LABELS;
    const present = open ? partsInPicture(shown) : [];
    if (present.join() === this.present.join()) return;
    this.present = present;
    this.apply();
  }

  private apply(): void {
    this.policy.setWanted(only(this.wanted, this.present), only(this.pinned, this.present));
  }
}
