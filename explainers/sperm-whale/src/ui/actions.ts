import type { ChapterAction } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { NOSE_STEP_IDS, OXYGEN_SUBJECT_IDS } from '../ids';
import type { ChapterActionId } from '../ids';
import { DEPTH_MARK_IDS } from '../model/marks';
import { PROBE_DEPTH_RANGE } from '../state';
import type { WhaleStoreState } from '../state';

export type WhaleActionId = ChapterActionId | 'depthMark';

const FIRST_NOSE_STEP = NOSE_STEP_IDS[0];

function parseNumber(value: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error(`Unexpected number "${value}"`);
  return parsed;
}

export const CHAPTER_ACTIONS: Record<WhaleActionId, ChapterAction<WhaleStoreState>> = {
  oxygen: {
    run: (state, value) => state.setOxygenFor(parseOption(value, OXYGEN_SUBJECT_IDS)),
    current: (state) => state.oxygenFor,
  },
  probeDepth: {
    run: (state, value) => state.setProbeDepth(parseNumber(value)),
    current: (state) => String(state.probeDepthM ?? PROBE_DEPTH_RANGE.default),
  },
  noseStep: {
    run: (state, value) => state.setNoseStep(parseOption(value, NOSE_STEP_IDS)),
    current: (state) => state.noseStep ?? FIRST_NOSE_STEP,
  },
  echoRange: {
    run: (state, value) => state.setEchoRange(parseNumber(value)),
    current: (state) => String(state.echoRangeM),
  },
  depthMark: {
    run: (state, value) => state.setDepthMark(parseOption(value, DEPTH_MARK_IDS)),
    current: (state) => state.depthMark ?? '',
  },
};
