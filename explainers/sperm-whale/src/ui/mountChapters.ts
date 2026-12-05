import { t } from '@core/i18n';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { mountRangeWidget } from '@core/ui/rangeWidget';
import { NOSE_STEP_IDS } from '../ids';
import { diveAt } from '../model/dive';
import { depthMarkM } from '../model/marks';
import {
  BUZZ_START_RANGE_M,
  OXYGEN_STORES,
  airShare,
  clickGapS,
  daylightShare,
  echoDelayS,
  pressureAtm,
} from '../model/physics';
import { ECHO_STEPS, echoMetresAt, echoStepOf } from '../state/echoScale';
import { PROBE_DEPTH_RANGE } from '../state';
import type { WhaleStore, WhaleStoreState } from '../state';
import { chapterOf } from './chapters';
import { mountMusicToggle } from './musicToggle';
import {
  formatSmallShare,
  formatAtm,
  formatDuration,
  formatMeters,
  formatMlPerKg,
  formatShare,
} from './format';

const FIRST_NOSE_STEP = NOSE_STEP_IDS[0];

function markDepthM(state: WhaleStoreState): number {
  return state.depthMark ? depthMarkM(state.depthMark) : diveAt(state.phase).depthM;
}

function mountBreath(root: Document, store: WhaleStore): Disposer {
  const stores = (state: WhaleStoreState) => OXYGEN_STORES[state.oxygenFor];
  return mountLiveReadouts(chapterOf(root, 'breath'), store, {
    oxygenLungs: (state) => formatShare(stores(state).lungs),
    oxygenBlood: (state) => formatShare(stores(state).blood),
    oxygenMuscle: (state) => formatShare(stores(state).muscle),
    oxygenPerKg: (state) => formatMlPerKg(stores(state).mlPerKg),
  });
}

function mountDescent(root: Document, store: WhaleStore): Disposer {
  const chapter = chapterOf(root, 'descent');
  return disposeAll([
    mountRangeWidget(chapter, store, {
      control: 'probeDepth',
      range: PROBE_DEPTH_RANGE,
      select: (state) => [state.probeDepthM ?? PROBE_DEPTH_RANGE.default] as const,
      value: ([depth]) => depth,
      format: ([depth]) => formatMeters(depth),
      set: (state, depth) => state.setProbeDepth(depth),
    }),
    mountLiveReadouts(chapter, store, {
      probePressure: (state) =>
        formatAtm(pressureAtm(state.probeDepthM ?? PROBE_DEPTH_RANGE.default)),
      probeAir: (state) =>
        formatSmallShare(airShare(state.probeDepthM ?? PROBE_DEPTH_RANGE.default)),
      probeLight: (state) =>
        formatSmallShare(daylightShare(state.probeDepthM ?? PROBE_DEPTH_RANGE.default)),
    }),
  ]);
}

function mountDark(root: Document, store: WhaleStore): Disposer {
  return mountLiveReadouts(chapterOf(root, 'dark'), store, {
    markDepth: (state) => formatMeters(markDepthM(state)),
    markPressure: (state) => formatAtm(pressureAtm(markDepthM(state))),
    markAir: (state) => formatSmallShare(airShare(markDepthM(state))),
  });
}

function mountNose(root: Document, store: WhaleStore): Disposer {
  return mountLiveReadouts(chapterOf(root, 'nose'), store, {
    noseCaption: (state) => t(`chapters.nose.captions.${state.noseStep ?? FIRST_NOSE_STEP}`),
  });
}

function mountHunt(root: Document, store: WhaleStore): Disposer {
  const chapter = chapterOf(root, 'hunt');
  return disposeAll([
    mountRangeWidget(chapter, store, {
      control: 'echoRange',
      range: { min: 0, max: ECHO_STEPS.length - 1, step: 1 },
      select: (state) => [state.echoRangeM] as const,
      value: ([range]) => echoStepOf(range),
      format: ([range]) => formatMeters(range),
      set: (state, step) => state.setEchoRange(echoMetresAt(step)),
    }),
    mountLiveReadouts(chapter, store, {
      echoDelay: (state) => formatDuration(echoDelayS(state.echoRangeM)),
      clickGap: (state) => formatDuration(clickGapS(state.echoRangeM)),
      clickMode: (state) =>
        t(
          state.echoRangeM <= BUZZ_START_RANGE_M
            ? 'chapters.hunt.modeBuzz'
            : 'chapters.hunt.modeUsual',
        ),
    }),
  ]);
}

export function mountWhaleUi(root: Document, store: WhaleStore): Disposer {
  return disposeAll([
    mountBreath(root, store),
    mountDescent(root, store),
    mountDark(root, store),
    mountNose(root, store),
    mountHunt(root, store),
    mountMusicToggle(root, store),
  ]);
}
