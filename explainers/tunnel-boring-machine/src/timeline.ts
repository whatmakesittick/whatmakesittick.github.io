import type { Phase, Timeline } from '@core/explainer';
import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { PHASE_IDS } from './ids';
import { CYCLE_SECONDS, PHASE_RANGES, SPEED_RANGE, distanceAt, phaseAt, rate } from './model';
import { PHASE_TONES } from './theme';
import { formatLength } from './ui/format';

const SCRUBBER_STEP_S = 0.1;
const FINE_STEP_S = 0.5;
const COARSE_STEP_S = 5;

function isInShaft(distance: number): boolean {
  return distance < 0;
}

export function formatPhase(phase: number): string {
  const distance = distanceAt(phase);
  if (isInShaft(distance)) return t('timeline.inShaft', { distance: formatLength(-distance) });
  return t('timeline.value', { distance: formatLength(distance) });
}

export function describePhase(phase: number): string {
  const distance = distanceAt(phase);
  const detail = t(`timeline.detail.${phaseAt(phase)}`);
  if (isInShaft(distance)) {
    return t('timeline.duringInShaft', { distance: formatLength(-distance), phase: detail });
  }
  return t('timeline.during', { distance: formatLength(distance), phase: detail });
}

export function formatSpeed(speed: number): string {
  return t('timeline.speedValue', { factor: formatNumber(speed) });
}

function describeSpeed(speed: number): string {
  if (speed === SPEED_RANGE.default) return t('timeline.speedNormal');
  return t('timeline.speedDescribe', { factor: formatNumber(speed) });
}

const PHASES: readonly Phase[] = PHASE_IDS.map((id) => ({
  id,
  start: PHASE_RANGES[id][0],
  end: PHASE_RANGES[id][1],
  labelKey: `timeline.phase.${id}`,
  jumpLabelKey: `timeline.jump.${id}`,
  tone: PHASE_TONES[id],
}));

export const TUNNEL_TIMELINE: Timeline = {
  cycle: CYCLE_SECONDS,
  loop: false,
  step: SCRUBBER_STEP_S,
  nudge: { fine: FINE_STEP_S, coarse: COARSE_STEP_S },
  labelKey: 'timeline.label',
  phasesLabelKey: 'timeline.phases',
  formatPhase,
  describePhase,
  rate,
  phases: PHASES,
  speed: {
    min: SPEED_RANGE.min,
    max: SPEED_RANGE.max,
    step: SPEED_RANGE.step,
    labelKey: 'timeline.speed',
    format: formatSpeed,
    describe: describeSpeed,
  },
};
