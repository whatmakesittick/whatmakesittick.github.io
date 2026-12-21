import { smoothstep } from '@core/math';
import { activeScheme } from '@core/theme';
import type { Scheme } from '@core/theme';
import type { AssemblyState, CameraView, LabelSet, RobotReading, ShellState } from '../ids';
import { FIT_KEYS } from '../model/phases';
import { shellRevealAt } from '../model/reveal';
import { robotAt } from '../model/robot';
import type { HumanoidRobotState } from './store';

export type LiveSource = Pick<HumanoidRobotState, 'phase' | 'fit' | 'gait' | 'grip' | 'kneeBend'>;

export type AssemblySource = LiveSource &
  Pick<HumanoidRobotState, 'playing' | 'view' | 'reveal' | 'focus'>;

export type LiveReader = (source: LiveSource) => RobotReading;

const UNFINISHED_LABEL_VIEWS: readonly CameraView[] = ['openBody', 'awakening'];
const SECTION_VIEW: CameraView = 'kneeSection';

function sameSource(a: LiveSource, b: LiveSource): boolean {
  return (
    a.phase === b.phase &&
    a.fit === b.fit &&
    a.gait === b.gait &&
    a.grip === b.grip &&
    a.kneeBend === b.kneeBend
  );
}

export function createLiveReader(): LiveReader {
  let last: (LiveSource & { reading: RobotReading }) | null = null;
  return (source) => {
    if (!last || !sameSource(last, source)) {
      const { phase, fit, gait, grip, kneeBend } = source;
      const reading = robotAt(phase, { fit, gait, grip, kneeBend });
      last = { phase, fit, gait, grip, kneeBend, reading };
    }
    return last.reading;
  };
}

export const liveReading: LiveReader = createLiveReader();

export function labelSetOf(camera: CameraView): LabelSet {
  return UNFINISHED_LABEL_VIEWS.includes(camera) ? 'unfinished' : 'walker';
}

export function sectionOf(camera: CameraView): boolean {
  return camera === SECTION_VIEW;
}

function revealedShell(phase: number): number {
  return Math.max(shellRevealAt(phase), smoothstep(phase, FIT_KEYS.settleStart, FIT_KEYS.crouched));
}

function writeShell(target: ShellState, { reveal, phase, view }: AssemblySource): ShellState {
  target.share = reveal ? revealedShell(phase) : Number(view.shell);
  target.instant = reveal;
  return target;
}

export function writeAssemblyState(
  target: AssemblyState,
  source: AssemblySource,
  camera: CameraView,
  read: LiveReader = liveReading,
): AssemblyState {
  target.phase = source.phase;
  target.playing = source.playing;
  target.reading = read(source);
  Object.assign(target.view, source.view);
  writeShell(target.shell, source);
  target.labelSet = labelSetOf(camera);
  target.section = sectionOf(camera);
  target.focus = source.focus;
  return target;
}

export function createAssemblyState(
  source: AssemblySource,
  camera: CameraView,
  read: LiveReader = liveReading,
  scheme: Scheme = activeScheme(),
): AssemblyState {
  return {
    phase: source.phase,
    playing: source.playing,
    reading: read(source),
    view: { ...source.view },
    shell: writeShell({ share: 0, instant: false }, source),
    labelSet: labelSetOf(camera),
    section: sectionOf(camera),
    focus: source.focus,
    scheme,
  };
}
