import { t } from '@core/i18n';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { mountRangeWidget } from '@core/ui/rangeWidget';
import { chapterElement } from '@core/ui/sections';
import type { StageId } from '../ids';
import { AIM_RANGE, beamWidthDeg, delayPs, strengthShare } from '../model/beam';
import { LATITUDE_RANGE, meanInView } from '../model/constellation';
import { HEIGHT_SLIDER, acrossKm, fewest, heightAt, positionOf, upDownMs } from '../model/coverage';
import { raceTimes } from '../model/race';
import type { RaceTimes } from '../model/race';
import { SKY_RANGE, choicesUntil } from '../model/schedule';
import { aimOf, liveLife, livePath } from '../state';
import type { StarlinkStore, StarlinkStoreState } from '../state';
import {
  formatAboutKilometres,
  formatAboutMs,
  formatBeamWidth,
  formatChoices,
  formatDegrees,
  formatDelay,
  formatFewest,
  formatInView,
  formatKilometres,
  formatMs,
  formatSeconds,
  formatStrength,
  formatUpDown,
  rounded,
} from './format';

const ACROSS_STEP_KM = 100;
const DISTANCE_STEP_KM = 10;
const FIRST_STAGE = 'launch' as const satisfies StageId;

function mountDish(root: Document, store: StarlinkStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'dish'), store, {
    control: 'aim',
    range: AIM_RANGE,
    select: (state) => [aimOf(state)] as const,
    value: ([aim]) => rounded(aim, AIM_RANGE.step),
    format: ([aim]) => formatDegrees(Math.abs(aim)),
    set: (state, degrees) => state.setAim(degrees),
    readouts: {
      aimDelay: ([aim]) => formatDelay(delayPs(aim)),
      aimWidth: ([aim]) => formatBeamWidth(beamWidthDeg(aim)),
      aimStrength: ([aim]) => formatStrength(strengthShare(aim)),
    },
  });
}

function mountLow(root: Document, store: StarlinkStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'low'), store, {
    control: 'height',
    range: HEIGHT_SLIDER,
    select: ({ height }) => [height] as const,
    value: ([height]) => positionOf(height),
    format: ([height]) => formatKilometres(height),
    set: (state, position) => state.setHeight(heightAt(position)),
    readouts: {
      heightTrip: ([height]) => formatUpDown(upDownMs(height)),
      heightAcross: ([height]) => formatAboutKilometres(acrossKm(height), ACROSS_STEP_KM),
      heightFewest: ([height]) => formatFewest(fewest(height)),
    },
  });
}

function mountChoice(root: Document, store: StarlinkStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'choice'), store, {
    control: 'sky',
    range: SKY_RANGE,
    select: (state) => [state.sky, state.route, livePath(state)] as const,
    value: ([sky]) => sky,
    format: ([sky]) => formatSeconds(sky),
    set: (state, seconds) => state.setSky(seconds),
    readouts: {
      skyDistance: ([, , { upKm }]) => formatAboutKilometres(upKm, DISTANCE_STEP_KM),
      skyElevation: ([, , { elevationDeg }]) => formatDegrees(elevationDeg),
      skyChanges: ([sky, route]) => formatChoices(choicesUntil(route, sky)),
      skyTrip: ([, , { totalMs }]) => formatAboutMs(totalMs),
    },
  });
}

function raceText({ race }: StarlinkStoreState, read: (times: RaceTimes) => number): string {
  return race === null ? t('units.pickRace') : formatMs(read(raceTimes(race)));
}

function mountLaser(root: Document, store: StarlinkStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'laser'), store, {
    raceSpace: (state) => raceText(state, ({ spaceMs }) => spaceMs),
    raceGlass: (state) => raceText(state, ({ glassMs }) => glassMs),
  });
}

function mountNet(root: Document, store: StarlinkStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'net'), store, {
    control: 'latitude',
    range: LATITUDE_RANGE,
    select: ({ latitude, net }) => [latitude, net] as const,
    value: ([latitude]) => latitude,
    format: ([latitude]) => formatDegrees(latitude),
    set: (state, degrees) => state.setLatitude(degrees),
    readouts: {
      netCount: ([, net]) => t(`units.netCount.${net}`),
      netInView: ([latitude, net]) => formatInView(meanInView(net, latitude)),
    },
  });
}

function shownStage(state: StarlinkStoreState): StageId {
  return liveLife(state)?.stage ?? FIRST_STAGE;
}

function mountLife(root: Document, store: StarlinkStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'life'), store, {
    stageWhen: (state) => t(`units.stageWhen.${shownStage(state)}`),
    stageFact: (state) => t(`units.stageFact.${shownStage(state)}`),
  });
}

export function mountStarlinkUi(root: Document, store: StarlinkStore): Disposer {
  return disposeAll(
    [mountDish, mountLow, mountChoice, mountLaser, mountNet, mountLife].map((mount) =>
      mount(root, store),
    ),
  );
}
