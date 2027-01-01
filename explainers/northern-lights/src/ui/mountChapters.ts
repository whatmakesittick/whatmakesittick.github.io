import { t } from '@core/i18n';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { mountRangeWidget } from '@core/ui/rangeWidget';
import type { NumericRange } from '@core/ui/range';
import { chapterElement } from '@core/ui/sections';
import { CITY_IDS, IMF_IDS } from '../ids';
import {
  CYCLE,
  DEFAULT_EXPOSURE_STEP,
  ENERGY_RANGE,
  ENERGY_STEPS,
  EXPOSURE_RANGE,
  EXPOSURE_STEPS,
  KP_RANGE,
  NIGHT_ENERGY_STEP,
  NIGHT_KP,
  NIGHT_STAND_KM,
  STAND_RANGE,
  WIND_RANGE,
  edgeOf,
  eyeSees,
  motionShows,
  outlookOf,
  pictureShows,
  speedKms,
  standFacts,
  thinnerAt,
  windFactsOf,
} from '../model';
import type { Outlook } from '../model';
import { brightestKm, liveBrightness, liveEvent } from '../state';
import type { AuroraStore, AuroraStoreState } from '../state';
import {
  daysText,
  degreesText,
  electronSpeedText,
  energyText,
  kilometresText,
  kpText,
  magneticText,
  minutesText,
  ringAngleText,
  ringDistanceText,
  secondsText,
  shieldText,
  sinceText,
  thinnerText,
  windSpeedText,
} from './format';

type Choice = Partial<AuroraStoreState>;

const NIGHT_UNITS: NumericRange = { min: 0, max: CYCLE, step: 1 };

function stepsOf({ min, max, step }: NumericRange): number[] {
  return Array.from({ length: Math.round((max - min) / step) + 1 }, (_, at) => min + at * step);
}

function rehearsing(store: AuroraStore, choices: readonly Choice[]): AuroraStore {
  const rehearse = () => choices.map((choice) => ({ ...store.getState(), ...choice }));
  return { ...store, rehearse };
}

function mountCurtains(root: Document, store: AuroraStore): Disposer {
  const choices = stepsOf(STAND_RANGE).map((standKm) => ({ standKm }));
  return mountRangeWidget(chapterElement(root, 'curtains'), rehearsing(store, choices), {
    control: 'stand',
    range: STAND_RANGE,
    select: ({ standKm }) => [standKm] as const,
    value: ([standKm]) => shownStand(standKm),
    format: ([standKm]) => kilometresText(shownStand(standKm)),
    set: (state, kilometres) => state.setStand(kilometres),
    readouts: {
      standAngle: ([standKm]) => degreesText(standFacts(standKm ?? NIGHT_STAND_KM).angleDeg),
      standLook: ([standKm]) => t(`units.look.${standFacts(standKm ?? NIGHT_STAND_KM).look}`),
    },
  });
}

function shownStand(standKm: number | null): number {
  const { step } = STAND_RANGE;
  return standKm ?? Math.round(NIGHT_STAND_KM / step) * step;
}

function mountColours(root: Document, store: AuroraStore): Disposer {
  const choices = stepsOf(ENERGY_RANGE).map((energyStep) => ({ energyStep }));
  return mountRangeWidget(chapterElement(root, 'colours'), rehearsing(store, choices), {
    control: 'energy',
    range: ENERGY_RANGE,
    select: ({ energyStep }) => [energyStep ?? NIGHT_ENERGY_STEP] as const,
    value: ([step]) => step,
    format: ([step]) => energyText(ENERGY_STEPS[step]),
    set: (state, step) => state.setEnergy(step),
    readouts: {
      electronSpeed: ([step]) => electronSpeedText(speedKms(ENERGY_STEPS[step])),
      electronHeight: ([step]) => kilometresText(brightestKm(ENERGY_STEPS[step])),
      electronAir: ([step]) => thinnerText(thinnerAt(brightestKm(ENERGY_STEPS[step]))),
    },
  });
}

function mountWind(root: Document, store: AuroraStore): Disposer {
  const choices = stepsOf(WIND_RANGE).map((windKms) => ({ windKms }));
  return mountRangeWidget(chapterElement(root, 'wind'), rehearsing(store, choices), {
    control: 'wind',
    range: WIND_RANGE,
    select: ({ windKms }) => [windKms] as const,
    value: ([kms]) => kms,
    format: ([kms]) => windSpeedText(kms),
    set: (state, kms) => state.setWind(kms),
    readouts: {
      windTravel: ([kms]) => daysText(windFactsOf(kms).travelDays),
      windShield: ([kms]) => shieldText(windFactsOf(kms).shieldKm),
      windWarning: ([kms]) => minutesText(windFactsOf(kms).warningMinutes),
    },
  });
}

function mountTail(root: Document, store: AuroraStore): Disposer {
  const choices = IMF_IDS.flatMap((imf) => stepsOf(NIGHT_UNITS).map((phase) => ({ imf, phase })));
  return mountLiveReadouts(chapterElement(root, 'tail'), rehearsing(store, choices), {
    tailSince: sinceText,
    tailEvent: (state) => t(`units.event.${liveEvent(state)}`),
  });
}

function shownOutlook({ city, kp }: AuroraStoreState): Outlook {
  return outlookOf(city, kp);
}

function mountRing(root: Document, store: AuroraStore): Disposer {
  const choices = stepsOf(KP_RANGE).flatMap((kp) => CITY_IDS.map((city) => ({ kp, city })));
  const chapter = chapterElement(root, 'ring');
  const rehearsed = rehearsing(store, choices);
  return disposeAll([
    mountRangeWidget(chapter, rehearsed, {
      control: 'kp',
      range: KP_RANGE,
      select: ({ kp }) => [kp ?? NIGHT_KP] as const,
      value: ([kp]) => kp,
      format: ([kp]) => kpText(kp),
      set: (state, kp) => state.setKp(kp),
      readouts: { ringEdge: ([kp]) => magneticText(edgeOf(kp)) },
    }),
    mountLiveReadouts(chapter, rehearsed, {
      cityVerdict: (state) => t(`units.verdict.${shownOutlook(state).verdict}`),
      cityDistance: (state) => ringDistanceText(shownOutlook(state)),
      cityAngle: (state) => ringAngleText(shownOutlook(state)),
    }),
  ]);
}

function mountWatch(root: Document, store: AuroraStore): Disposer {
  const choices = stepsOf(EXPOSURE_RANGE).flatMap((exposureStep) =>
    stepsOf(NIGHT_UNITS).map((phase) => ({ exposureStep, phase })),
  );
  return mountRangeWidget(chapterElement(root, 'watch'), rehearsing(store, choices), {
    control: 'exposure',
    range: EXPOSURE_RANGE,
    select: (state) => {
      const step = state.exposureStep ?? DEFAULT_EXPOSURE_STEP;
      const brightness = liveBrightness(state);
      return [step, eyeSees(brightness), pictureShows(brightness, EXPOSURE_STEPS[step])] as const;
    },
    value: ([step]) => step,
    format: ([step]) => secondsText(EXPOSURE_STEPS[step]),
    set: (state, step) => state.setExposure(step),
    readouts: {
      eyeSees: ([, eye]) => t(`units.eye.${eye}`),
      pictureShows: ([, , picture]) => t(`units.picture.${picture}`),
      motionShows: ([step]) => t(`units.motion.${motionShows(EXPOSURE_STEPS[step])}`),
    },
  });
}

export function mountAuroraUi(root: Document, store: AuroraStore): Disposer {
  return disposeAll(
    [mountCurtains, mountColours, mountWind, mountTail, mountRing, mountWatch].map((mount) =>
      mount(root, store),
    ),
  );
}
