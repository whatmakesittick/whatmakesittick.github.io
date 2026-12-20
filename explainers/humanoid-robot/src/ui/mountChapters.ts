import { toDegrees, toRadians } from '@core/math';
import { requireElement } from '@core/ui/dom';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { mountRangeWidget } from '@core/ui/rangeWidget';
import { watch } from '@core/ui/subscribe';
import type { RobotReading } from '../ids';
import { KNEE_BEND_RANGE, liveReading } from '../state';
import type { HumanoidRobotStore, HumanoidRobotStoreState } from '../state';
import { chapterElement } from './chapters';
import {
  formatCentimetres,
  formatDegrees,
  formatFeet,
  formatKilonewtons,
  formatNewtons,
  formatPercent,
  formatTurns,
} from './format';
import { feetDown, kneeDegrees, turnsFromFitted } from './reading';
import { gripTone } from './readouts';

const TONE_PROPERTY = '--tone';

function robot(state: HumanoidRobotStoreState): RobotReading {
  return liveReading(state);
}

function showTone(element: HTMLElement, tone: string): void {
  if (element.style.getPropertyValue(TONE_PROPERTY) !== tone) {
    element.style.setProperty(TONE_PROPERTY, tone);
  }
}

export function kneeBendDegrees(state: HumanoidRobotStoreState): number {
  const { kneeBend } = state;
  return Math.round(kneeBend === null ? kneeDegrees(robot(state)) : toDegrees(kneeBend));
}

function mountKneeBend(chapter: HTMLElement, store: HumanoidRobotStore): Disposer {
  return mountRangeWidget(chapter, store, {
    control: 'kneeBend',
    range: KNEE_BEND_RANGE,
    select: (state) => [kneeBendDegrees(state)] as const,
    value: ([degrees]) => degrees,
    format: ([degrees]) => formatDegrees(degrees),
    set: (state, degrees) => state.setKneeBend(toRadians(degrees)),
  });
}

function mountKnee(root: Document, store: HumanoidRobotStore): Disposer {
  const chapter = chapterElement(root, 'knee');
  return disposeAll([
    mountKneeBend(chapter, store),
    mountLiveReadouts(chapter, store, {
      kneeTurns: (state) => formatTurns(turnsFromFitted(robot(state))),
      kneeLinkPush: (state) => formatKilonewtons(robot(state).knee.pushLinkage),
      kneeLeverPush: (state) => formatKilonewtons(robot(state).knee.pushLever),
    }),
  ]);
}

function mountWalk(root: Document, store: HumanoidRobotStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'walk'), store, {
    walkFeet: (state) => formatFeet(feetDown(robot(state).balance)),
    walkLead: (state) => formatCentimetres(robot(state).balance.lead),
  });
}

function mountForearm(root: Document, store: HumanoidRobotStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'forearm'), store, {
    fingerClose: (state) => formatPercent(robot(state).fingerClose),
  });
}

function mountFit(root: Document, store: HumanoidRobotStore): Disposer {
  const chapter = chapterElement(root, 'fit');
  const squeeze = requireElement(chapter, '[data-readout="fitGrip"]');
  return disposeAll([
    mountLiveReadouts(chapter, store, {
      fitGrip: (state) => formatNewtons(robot(state).grip.squeeze),
      fitNeed: (state) => formatNewtons(robot(state).grip.need),
    }),
    watch(
      store,
      (state) => gripTone(robot(state)),
      (tone) => showTone(squeeze, tone),
    ),
  ]);
}

export function mountRobotUi(root: Document, store: HumanoidRobotStore): Disposer {
  return disposeAll(
    [mountKnee, mountWalk, mountForearm, mountFit].map((mount) => mount(root, store)),
  );
}
