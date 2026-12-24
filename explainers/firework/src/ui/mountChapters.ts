import { t } from '@core/i18n';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { requireElement, setAttributes } from '@core/ui/dom';
import { mountRangeWidget } from '@core/ui/rangeWidget';
import { chapterElement } from '@core/ui/sections';
import { watchLocalized } from '@core/ui/subscribe';
import { FUSE, burstOutcome, climbSpeedAt, heightAt } from '../model/flight';
import { OUTER } from '../model/geometry';
import { timingOf } from '../model/phases';
import { realMillisecondsPerSecond } from '../model/playback';
import { liveShow } from '../state';
import type { FireworkStore, FireworkStoreState } from '../state';
import {
  formatFuse,
  formatMetres,
  formatOutcome,
  formatPace,
  formatShellSpeed,
  formatStarSize,
} from './format';
import { shellHeightText, speedText, widthText } from './readouts';

const COLOUR_TURNS_AT = 0.5;

function paceText(state: FireworkStoreState): string {
  return formatPace(realMillisecondsPerSecond(state.phase, timingOf(state), state.speed));
}

function starSizeText(state: FireworkStoreState): string {
  const { radiusShare } = liveShow(state).burst;
  return radiusShare > 0 ? formatStarSize(OUTER.size * radiusShare) : t('units.burntOut');
}

function starColourText(state: FireworkStoreState): string {
  const { burstAge, burst } = liveShow(state);
  if (burstAge === null) return t('units.notYet');
  if (burst.radiusShare === 0) return t('units.starColour.out');
  return t(`units.starColour.${burst.changed < COLOUR_TURNS_AT ? 'first' : 'second'}`);
}

function mountLaunch(root: Document, store: FireworkStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'launch'), store, {
    launchSpeed: speedText,
    launchHeight: shellHeightText,
    launchPace: paceText,
  });
}

function mountFuse(root: Document, store: FireworkStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'fuse'), store, {
    control: 'fuse',
    range: FUSE,
    select: ({ fuse }) => [fuse] as const,
    value: ([fuse]) => fuse,
    format: ([fuse]) => formatFuse(fuse),
    set: (state, fuse) => state.setFuse(fuse),
    readouts: {
      fuseHeight: ([fuse]) => formatMetres(heightAt(fuse)),
      fuseSpeed: ([fuse]) => formatShellSpeed(climbSpeedAt(fuse)),
      fuseOutcome: ([fuse]) => formatOutcome(burstOutcome(fuse)),
    },
  });
}

function mountRound(root: Document, store: FireworkStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'round'), store, {
    roundWidth: widthText,
    roundStarSpeed: speedText,
  });
}

function mountStar(root: Document, store: FireworkStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'star'), store, {
    starLeft: starSizeText,
    starColour: starColourText,
  });
}

function mountFinale(root: Document, store: FireworkStore): Disposer {
  const button = requireElement(chapterElement(root, 'pattern'), '[data-action="finale"]');
  return watchLocalized(
    store,
    ({ finale }) => finale !== null,
    (running) => setAttributes(button, { title: running && t('controls.finale.stop') }),
  );
}

export function mountFireworkUi(root: Document, store: FireworkStore): Disposer {
  return disposeAll(
    [mountLaunch, mountFuse, mountRound, mountStar, mountFinale].map((mount) => mount(root, store)),
  );
}
