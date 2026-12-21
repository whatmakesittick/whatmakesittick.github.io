import type { Readout } from '@core/explainer';
import type { GripReading, RobotReading } from '../ids';
import { liveReading } from '../state';
import type { HumanoidRobotStoreState } from '../state';
import { THEME } from '../theme';
import {
  formatClock,
  formatDegrees,
  formatEmptyHand,
  formatGrip,
  formatKilonewtons,
  formatNewtons,
  formatPercent,
  formatPlace,
  formatTurns,
} from './format';
import { isSlipping, isWaking, kneeDegrees, turnsFromFitted } from './reading';

type ReadoutState = HumanoidRobotStoreState;

export const NEUTRAL_TONE = 'var(--text)';
export const SLIPPING_TONE = THEME.hoistOrange;

export function clockText({ phase }: Pick<ReadoutState, 'phase'>): string {
  return formatClock(phase);
}

export const KNEE_LABELS: Readonly<Record<string, readonly [string, string]>> = {
  knee: ['readouts.knee', 'readouts.newKnee'],
  kneePush: ['readouts.kneePush', 'readouts.newKneeTurns'],
};

export function kneeText(reading: RobotReading): string {
  return formatDegrees(kneeDegrees(isWaking(reading) ? reading.unfinished : reading));
}

export function kneePushText(reading: RobotReading): string {
  return isWaking(reading)
    ? formatTurns(turnsFromFitted(reading.unfinished))
    : formatKilonewtons(reading.knee.pushLinkage);
}

export function weightText({ balance }: RobotReading): string {
  return formatPercent(balance.leftShare);
}

export function gripText({ grip }: RobotReading): string {
  return grip.holding ? formatGrip(grip.squeeze, grip.need) : formatEmptyHand();
}

function heldText({ holding }: GripReading, newtons: number): string {
  return holding ? formatNewtons(newtons) : formatEmptyHand();
}

export function squeezeText({ grip }: RobotReading): string {
  return heldText(grip, grip.squeeze);
}

export function needText({ grip }: RobotReading): string {
  return heldText(grip, grip.need);
}

export function gripTone({ grip }: RobotReading): string {
  return isSlipping(grip) ? SLIPPING_TONE : NEUTRAL_TONE;
}

export function partText({ fit }: RobotReading): string {
  return formatPlace(fit.place);
}

export function robot(state: ReadoutState): RobotReading {
  return liveReading(state);
}

export const ROBOT_READOUTS: readonly Readout<ReadoutState>[] = [
  {
    id: 'clock',
    labelKey: 'readouts.clock',
    numeric: true,
    value: clockText,
  },
  {
    id: 'knee',
    labelKey: KNEE_LABELS.knee[0],
    numeric: true,
    value: (state) => kneeText(robot(state)),
  },
  {
    id: 'kneePush',
    labelKey: KNEE_LABELS.kneePush[0],
    numeric: true,
    value: (state) => kneePushText(robot(state)),
  },
  {
    id: 'weight',
    labelKey: 'readouts.weight',
    numeric: true,
    value: (state) => weightText(robot(state)),
    meter: { share: (state) => robot(state).balance.leftShare, fill: THEME.weight },
  },
  {
    id: 'grip',
    labelKey: 'readouts.grip',
    numeric: true,
    value: (state) => gripText(robot(state)),
    tone: (state) => gripTone(robot(state)),
  },
  {
    id: 'part',
    labelKey: 'readouts.part',
    numeric: false,
    value: (state) => partText(robot(state)),
  },
];
