import { t } from '@core/i18n';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { requireElement } from '@core/ui/dom';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { mountRangeWidget } from '@core/ui/rangeWidget';
import { chapterElement } from '@core/ui/sections';
import { ENGINE_IDS } from '../ids';
import type { EngineId } from '../ids';
import {
  BURN_RANGE,
  DESCENT_RANGE,
  FILL_RANGE,
  FLIGHT,
  FULL_MASS,
  MINUTE,
  MOMENTS,
  PASS_RANGE,
  REAL_PASS,
  brakeAt,
  massAt,
  outcomeOf,
  passExtraKmh,
  placeAt,
  thrustReading,
  trackOf,
} from '../model';
import { burnSeconds, descentReading, descentSeconds, fillMinutes, liveRun } from '../state';
import type { ArtemisStore, ArtemisStoreState } from '../state';
import { mountClimbChart } from './climbChart';
import {
  clockText,
  formatCutoffMass,
  formatCutoffSpeed,
  formatFillTime,
  formatFuelLeft,
  formatHeight,
  formatKilometres,
  formatMass,
  formatOutcome,
  formatPush,
  formatSeconds,
  formatShare,
  formatSpeed,
  formatTank,
  formatThrust,
  formatToSplash,
  rounded,
} from './format';
import { mountStack } from './stackDrawing';

const STACK_HOST = '[data-stack]';
const NO_ENGINE = 'none';

const EVERY_ENGINE = [null, ...ENGINE_IDS].map((engine) => ({ engine }));
const WIDEST_PASSES = [PASS_RANGE.min, REAL_PASS, PASS_RANGE.max].map((pass) => ({ pass }));

function rehearsing(
  store: ArtemisStore,
  choices: readonly Partial<ArtemisStoreState>[],
): ArtemisStore {
  const rehearse = () => choices.map((choice) => ({ ...store.getState(), ...choice }));
  return { ...store, rehearse };
}

function filledMass(minutes: number): ReturnType<typeof massAt> {
  return massAt(MOMENTS.filling + minutes * MINUTE, FLIGHT);
}

function mountCold(root: Document, store: ArtemisStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'cold'), store, {
    control: 'fill',
    range: FILL_RANGE,
    select: (state) => [fillMinutes(state)] as const,
    value: ([minutes]) => rounded(minutes, FILL_RANGE.step),
    format: ([minutes]) => formatFillTime(Math.round(minutes)),
    set: (state, minutes) => state.setFill(minutes),
    readouts: {
      fillHydrogen: ([minutes]) =>
        formatTank(filledMass(minutes).parts.hydrogen, FULL_MASS.hydrogen),
      fillOxygen: ([minutes]) => formatTank(filledMass(minutes).parts.oxygen, FULL_MASS.oxygen),
      fillRocket: ([minutes]) => formatMass(filledMass(minutes).total),
    },
  });
}

function mountBoosters(root: Document, store: ArtemisStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'boosters'), store, {
    control: 'burn',
    range: BURN_RANGE,
    select: (state) => [burnSeconds(state)] as const,
    value: ([seconds]) => rounded(seconds, BURN_RANGE.step),
    format: ([seconds]) => formatSeconds(seconds),
    set: (state, seconds) => state.setBurn(seconds),
    readouts: {
      burnThrust: ([seconds]) => formatThrust(thrustReading(seconds, FLIGHT).boostersKn),
      burnShare: ([seconds]) => formatShare(thrustReading(seconds, FLIGHT).share),
      burnLeft: ([seconds]) => formatFuelLeft(massAt(seconds, FLIGHT).parts.boosterFuel),
    },
  });
}

function shownEngine({ engine }: ArtemisStoreState): EngineId | typeof NO_ENGINE {
  return engine ?? NO_ENGINE;
}

function mountCore(root: Document, store: ArtemisStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'core'), rehearsing(store, EVERY_ENGINE), {
    engineFlights: (state) => t(`units.engineFlights.${shownEngine(state)}`),
    engineStory: (state) => t(`units.engineStory.${shownEngine(state)}`),
  });
}

function mountKeep(root: Document, store: ArtemisStore): Disposer {
  const chapter = chapterElement(root, 'keep');
  return disposeAll([
    mountStack(requireElement(chapter, STACK_HOST), store),
    mountClimbChart(chapter, store),
    mountLiveReadouts(chapter, store, {
      keepMass: (state) => formatCutoffMass(massAt(MOMENTS.cutoff, liveRun(state)).total),
      keepSpeed: (state) => formatCutoffSpeed(placeAt(MOMENTS.cutoff, liveRun(state)).speedKmh),
    }),
  ]);
}

function mountMoon(root: Document, store: ArtemisStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'moon'), rehearsing(store, WIDEST_PASSES), {
    control: 'pass',
    range: PASS_RANGE,
    select: ({ pass }) => [pass] as const,
    value: ([pass]) => pass,
    format: ([pass]) => formatKilometres(pass),
    set: (state, kilometres) => state.setPass(kilometres),
    readouts: {
      passOutcome: ([pass]) => formatOutcome(outcomeOf(pass)),
      passPush: ([pass]) => formatPush(passExtraKmh(pass)),
      passBack: ([pass]) => clockText(trackOf(pass).endSeconds),
    },
  });
}

function mountHome(root: Document, store: ArtemisStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'home'), store, {
    control: 'descent',
    range: DESCENT_RANGE,
    select: (state) => [descentSeconds(state)] as const,
    value: ([since]) => rounded(since, DESCENT_RANGE.step),
    format: ([since]) => formatToSplash(DESCENT_RANGE.max - since),
    set: (state, since) => state.setDescent(since),
    readouts: {
      descentHeight: ([since]) => formatHeight(descentReading(since).heightKm),
      descentSpeed: ([since]) => formatSpeed(descentReading(since).speedKmh),
      descentBrake: ([since]) => t(`units.brake.${brakeAt(since)}`),
    },
  });
}

export function mountArtemisUi(root: Document, store: ArtemisStore): Disposer {
  return disposeAll(
    [mountCold, mountBoosters, mountCore, mountKeep, mountMoon, mountHome].map((mount) =>
      mount(root, store),
    ),
  );
}
