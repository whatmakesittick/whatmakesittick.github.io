import { formatFixed, formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { mountRangeWidget } from '@core/ui/rangeWidget';
import { chapterElement } from '@core/ui/sections';
import { BOILER_TEMP_RANGE, GRIND_RANGE, HEATER_POWER_RANGE } from '../state';
import type { CoffeeStore, CoffeeStoreState } from '../state';
import { COMPARE_ROW_IDS, COMPARISON } from '../model/compare';
import type { CompareRowId, CompareValue } from '../model/compare';
import { dripFlowGps, fullPotSeconds } from '../model/dripPower';
import { shotAt } from '../model/grind';
import { mokaGasAt } from '../model/mokaGas';
import {
  formatBarTwo,
  formatCelsius,
  formatGramsPerSecond,
  formatMicrometres,
  formatMinutes,
  formatSeconds,
  formatWatts,
} from './format';

const SECONDS_PER_MINUTE = 60;
const GRIND_SLIDER = { min: 0, max: 45, step: 1 } as const;
const GRIND_COARSEST_UM = GRIND_RANGE.max;
const GRIND_UM_PER_STEP = GRIND_RANGE.step;
const NO_PATH_CAPTION = 'none';

function grindSliderOf(grindUm: number): number {
  return (GRIND_COARSEST_UM - grindUm) / GRIND_UM_PER_STEP;
}

function grindOf(slider: number): number {
  return GRIND_COARSEST_UM - GRIND_UM_PER_STEP * slider;
}

function formatCompare({ format, values, digits }: CompareValue): string {
  const text = Object.fromEntries(
    Object.entries(values).map(([name, value]) => [
      name,
      digits === undefined ? formatNumber(value) : formatFixed(value, digits),
    ]),
  );
  return t(`chapters.cup.formats.${format}`, text);
}

function mountMoka(root: Document, store: CoffeeStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'moka'), store, {
    control: 'boiler-temp',
    range: BOILER_TEMP_RANGE,
    select: (state) => [state.boilerTempC] as const,
    value: ([tempC]) => tempC,
    format: ([tempC]) => formatCelsius(tempC),
    set: (state, tempC) => state.setBoilerTemp(tempC),
    readouts: {
      mokaVapour: ([tempC]) => formatBarTwo(mokaGasAt(tempC).vapourBar),
      mokaAir: ([tempC]) => formatBarTwo(mokaGasAt(tempC).airBar),
      mokaTotal: ([tempC]) => formatBarTwo(mokaGasAt(tempC).totalBar),
      mokaPush: ([tempC]) => formatBarTwo(mokaGasAt(tempC).pushBar),
    },
  });
}

function mountDrip(root: Document, store: CoffeeStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'drip'), store, {
    control: 'heater-power',
    range: HEATER_POWER_RANGE,
    select: (state) => [state.heaterW] as const,
    value: ([heaterW]) => heaterW,
    format: ([heaterW]) => formatWatts(heaterW),
    set: (state, heaterW) => state.setHeaterPower(heaterW),
    readouts: {
      dripFlow: ([heaterW]) => formatGramsPerSecond(dripFlowGps(heaterW)),
      dripPotTime: ([heaterW]) => formatMinutes(fullPotSeconds(heaterW) / SECONDS_PER_MINUTE),
    },
  });
}

function mountEspresso(root: Document, store: CoffeeStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'espresso'), store, {
    pathCaption: (state) => t(`chapters.espresso.captions.${state.pathStep ?? NO_PATH_CAPTION}`),
  });
}

function mountPuck(root: Document, store: CoffeeStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'puck'), store, {
    control: 'grind',
    range: GRIND_SLIDER,
    select: (state) => [state.grindUm] as const,
    value: ([grindUm]) => grindSliderOf(grindUm),
    format: ([grindUm]) => formatMicrometres(grindUm),
    set: (state, slider) => state.setGrind(grindOf(slider)),
    readouts: {
      grindFlow: ([grindUm]) => formatGramsPerSecond(shotAt(grindUm).flowGps),
      grindShotTime: ([grindUm]) => formatSeconds(shotAt(grindUm).shotSeconds),
      grindVerdict: ([grindUm]) => t(`chapters.puck.verdicts.${shotAt(grindUm).verdict}`),
    },
  });
}

const COMPARE_READOUT_IDS: Readonly<Record<CompareRowId, string>> = {
  pressure: 'comparePressure',
  time: 'compareTime',
  ratio: 'compareRatio',
  strength: 'compareStrength',
  yield: 'compareYield',
  caffeine: 'compareCaffeine',
};

function mountCup(root: Document, store: CoffeeStore): Disposer {
  const rows = Object.fromEntries(
    COMPARE_ROW_IDS.map((row) => [
      COMPARE_READOUT_IDS[row],
      (state: CoffeeStoreState) => formatCompare(COMPARISON[state.machine][row]),
    ]),
  );
  return mountLiveReadouts(chapterElement(root, 'cup'), store, rows);
}

export function mountCoffeeUi(root: Document, store: CoffeeStore): Disposer {
  return disposeAll([
    mountMoka(root, store),
    mountDrip(root, store),
    mountEspresso(root, store),
    mountPuck(root, store),
    mountCup(root, store),
  ]);
}
