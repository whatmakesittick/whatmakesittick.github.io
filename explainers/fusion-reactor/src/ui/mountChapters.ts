import { t } from '@core/i18n';
import { requireElement } from '@core/ui/dom';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { mountRangeWidget } from '@core/ui/rangeWidget';
import type { PresetId } from '../ids';
import { followPair } from '../model/pairPath';
import { realMillisecondsPerSecond } from '../model/playback';
import { TEMPERATURE_SLIDER } from '../model/fusionPower';
import { TWIST_SLIDER } from '../model/twist';
import { liveShot, sliderPosition, sliderTemperature } from '../state';
import type { FusionStore, FusionStoreState } from '../state';
import { formatLaps, formatOutcome, formatPace, formatTwist } from './format';
import { currentText, fusionText, temperatureText, twistText } from './readouts';

function chapterElement(root: ParentNode, preset: PresetId): HTMLElement {
  return requireElement(root, `.chapter[data-preset="${preset}"]`);
}

function lapsToWall(state: FusionStoreState): string {
  const { outcome, laps } = followPair(liveShot(state).twist);
  return outcome === 'held' ? t('units.keepsGoing') : formatLaps(laps);
}

function paceText({ phase, ending, speed }: FusionStoreState): string {
  return formatPace(realMillisecondsPerSecond(phase, ending, speed));
}

function mountLeak(root: Document, store: FusionStore): Disposer {
  const chapter = chapterElement(root, 'leak');
  return disposeAll([
    mountRangeWidget(chapter, store, {
      control: 'twist',
      range: TWIST_SLIDER,
      select: (state) => [sliderPosition(state), liveShot(state).twist] as const,
      value: ([position]) => position,
      format: ([, twist]) => formatTwist(twist),
      set: (state, position) => state.setTwist(position),
    }),
    mountLiveReadouts(chapter, store, {
      leakOutcome: (state) => formatOutcome(liveShot(state).outcome),
      leakLaps: lapsToWall,
    }),
  ]);
}

function mountCurrent(root: Document, store: FusionStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'current'), store, {
    currentNow: currentText,
    currentTwist: twistText,
  });
}

function mountHot(root: Document, store: FusionStore): Disposer {
  const chapter = chapterElement(root, 'hot');
  return mountRangeWidget(chapter, store, {
    control: 'temperature',
    range: TEMPERATURE_SLIDER,
    select: (state) =>
      [sliderTemperature(state), temperatureText(state), fusionText(state)] as const,
    value: ([temperature]) => temperature,
    format: ([, temperature]) => temperature,
    set: (state, temperature) => state.setTemperature(temperature),
    readouts: { fusionAtTemperature: ([, , power]) => power },
  });
}

function mountMeeting(root: Document, store: FusionStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'meeting'), store, {
    fusionNow: fusionText,
  });
}

function mountSlip(root: Document, store: FusionStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'slip'), store, { slipPace: paceText });
}

export function mountFusionUi(root: Document, store: FusionStore): Disposer {
  return disposeAll(
    [mountLeak, mountCurrent, mountHot, mountMeeting, mountSlip].map((mount) => mount(root, store)),
  );
}
