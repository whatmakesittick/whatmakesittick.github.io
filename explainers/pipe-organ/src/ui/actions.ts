import type { ChapterAction } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import {
  KEY_OPTION_IDS,
  PIPE_STOP_IDS,
  STOP_ACTION_IDS,
  STOP_IDS,
  SWITCH_OPTION_IDS,
} from '../ids';
import type { ChapterActionId, StopId, SwitchOptionId } from '../ids';
import { MOMENTS, keyHeld } from '../model/note';
import { registrationOf } from '../model/stops';
import type { PipeOrganStoreState } from '../state';

type Action = ChapterAction<PipeOrganStoreState>;

function isOn(value: string): boolean {
  return parseOption(value, SWITCH_OPTION_IDS) === 'on';
}

function switchValue(on: boolean): SwitchOptionId {
  return on ? 'on' : 'off';
}

const KEY_ACTION: Action = {
  run: (state, value) => {
    if (parseOption(value, KEY_OPTION_IDS) === 'hold') {
      state.setPhase(MOMENTS.held);
      state.pause();
      return;
    }
    state.setPhase(MOMENTS.keyUp);
    state.play();
  },
  current: ({ playing, phase }) => (!playing && keyHeld(phase) ? 'hold' : ''),
};

function stopAction(stop: StopId): Action {
  return {
    run: (state, value) => state.toggleStop(parseOption(value, STOP_IDS)),
    current: (state) => (state.stops.includes(stop) ? stop : ''),
  };
}

const STOP_ACTIONS = Object.fromEntries(
  STOP_IDS.map((stop) => [STOP_ACTION_IDS[stop], stopAction(stop)]),
) as Record<(typeof STOP_ACTION_IDS)[StopId], Action>;

export const CHAPTER_ACTIONS: Record<ChapterActionId, Action> = {
  ...STOP_ACTIONS,
  key: KEY_ACTION,
  sound: {
    run: (state, value) => state.setView({ sound: isOn(value) }),
    current: (state) => switchValue(state.view.sound),
  },
  blower: {
    run: (state, value) => state.setBlower(isOn(value)),
    current: (state) => switchValue(state.blower),
  },
  pipe: {
    run: (state, value) => state.setStops([parseOption(value, PIPE_STOP_IDS)]),
    current: (state) => registrationOf(state.stops) ?? '',
  },
};
