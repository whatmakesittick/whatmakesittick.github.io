import type { Readout } from '@core/explainer';
import { clamp } from '@core/math';
import { t } from '@core/i18n';
import type { MachineId } from '../ids';
import { brewAt } from '../model/brew';
import { DRIP_FINAL_ML, ESPRESSO_RECIPE, MOKA_FINAL_ML } from '../model/recipes';
import type { CoffeeStoreState } from '../state';
import { MACHINE_TONES, THEME } from '../theme';
import { formatBar, formatCelsius, formatClock, formatMl } from './format';

export const PRESSURE_METER_MAX_BAR = 10;
const TEMP_METER_RANGE_C = { min: 20, max: 120 } as const;

export const FINAL_ML: Readonly<Record<MachineId, number>> = {
  moka: MOKA_FINAL_ML,
  drip: DRIP_FINAL_ML,
  espresso: ESPRESSO_RECIPE.yieldG,
};

const reading = (state: CoffeeStoreState) => brewAt(state.machine, state.phase);

export const COFFEE_READOUTS: readonly Readout<CoffeeStoreState>[] = [
  {
    id: 'pressure',
    labelKey: 'readouts.pressure',
    numeric: true,
    value: (state) => formatBar(reading(state).pressureBar),
    tone: (state) => MACHINE_TONES[state.machine],
    meter: {
      share: (state) => clamp(reading(state).pressureBar / PRESSURE_METER_MAX_BAR, 0, 1),
      fill: THEME.brew,
    },
  },
  {
    id: 'waterTemp',
    labelKey: 'readouts.waterTemp',
    numeric: true,
    value: (state) => formatCelsius(reading(state).waterTempC),
    meter: {
      share: (state) =>
        clamp(
          (reading(state).waterTempC - TEMP_METER_RANGE_C.min) /
            (TEMP_METER_RANGE_C.max - TEMP_METER_RANGE_C.min),
          0,
          1,
        ),
      fill: THEME.hotWater,
    },
  },
  {
    id: 'coffee',
    labelKey: 'readouts.coffee',
    numeric: true,
    value: (state) => formatMl(reading(state).coffeeMl),
    meter: {
      share: (state) => clamp(reading(state).coffeeMl / FINAL_ML[state.machine], 0, 1),
      fill: THEME.coffee,
    },
  },
  {
    id: 'brewClock',
    labelKey: 'readouts.brewClock',
    numeric: true,
    value: (state) => formatClock(reading(state).seconds),
  },
  {
    id: 'now',
    labelKey: 'readouts.now',
    numeric: false,
    value: (state) => t(`phaseNotes.${state.machine}.${reading(state).phase}`),
  },
];
