import { t } from '@core/i18n';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { mountRangeWidget } from '@core/ui/rangeWidget';
import { chapterElement } from '@core/ui/sections';
import type { FlightReading, MotorsChoice } from '../ids';
import {
  BATTERY_RANGE_KG,
  MOTOR_COUNT,
  MOTOR_MAX_KGF,
  dragN,
  hoverMinutes,
  hoverPowerKw,
  hoverThrusts,
  toKgf,
  totalMassKg,
  workingMean,
} from '../model';
import { liveReading } from '../state';
import type { HoverboardStore, HoverboardStoreState } from '../state';
import {
  formatCentimetres,
  formatKgf,
  formatKilograms,
  formatKilowatts,
  formatKmh,
  formatMinutes,
  formatNewtons,
  formatPercent,
  formatPercentMore,
  formatPower,
  formatSpread,
  formatTilt,
  formatMetresPerSecond,
  formatTimesWeight,
} from './format';
import { busiestShare, shiftMetres, spreadKgf } from './loads';

const PERCENT = 100;
const BATTERY_CONTROL = 'batteryMass';

function flightOf(state: HoverboardStoreState) {
  return liveReading(state).flight;
}

function groundEffectPercent({ thrustN, groundEffect }: FlightReading): number {
  return thrustN > 0 ? (groundEffect - 1) * PERCENT : 0;
}

function mountLift(root: Document, store: HoverboardStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'lift'), store, {
    liftEach: (state) => formatKgf(toKgf(workingMean(flightOf(state)))),
    liftWake: (state) => formatMetresPerSecond(flightOf(state).wakeSpeed),
    liftGround: (state) => formatPercentMore(groundEffectPercent(flightOf(state))),
  });
}

function mountBalance(root: Document, store: HoverboardStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'balance'), store, {
    balanceShift: (state) => formatCentimetres(shiftMetres(flightOf(state))),
    balanceSpread: (state) => formatSpread(spreadKgf(flightOf(state))),
  });
}

function mountMoving(root: Document, store: HoverboardStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'moving'), store, {
    movingTilt: (state) => formatTilt(flightOf(state).tilt),
    movingSpeed: (state) => formatKmh(flightOf(state).speed),
    movingDrag: (state) => formatNewtons(dragN(flightOf(state).speed)),
  });
}

function fullThrustKgf(motors: MotorsChoice): number {
  const working = motors === 'oneOut' ? MOTOR_COUNT - 1 : MOTOR_COUNT;
  return working * MOTOR_MAX_KGF;
}

function massOf({ riderKg, batteryKg }: HoverboardStoreState): number {
  return totalMassKg(riderKg, batteryKg);
}

function canHover(massKg: number, motors: MotorsChoice): boolean {
  return toKgf(Math.max(...hoverThrusts(massKg, motors))) <= MOTOR_MAX_KGF;
}

type ChapterText = (state: HoverboardStoreState) => string;

function unlessTooHeavy(format: ChapterText): ChapterText {
  return (state) => (canHover(massOf(state), state.motors) ? format(state) : t('units.tooHeavy'));
}

function mountEnergy(root: Document, store: HoverboardStore): Disposer {
  const chapter = chapterElement(root, 'energy');
  return disposeAll([
    mountRangeWidget(chapter, store, {
      control: BATTERY_CONTROL,
      range: BATTERY_RANGE_KG,
      select: (state) => [state.batteryKg] as const,
      value: ([batteryKg]) => batteryKg,
      format: ([batteryKg]) => formatKilograms(batteryKg),
      set: (state, batteryKg) => state.setBatteryKg(batteryKg),
    }),
    mountLiveReadouts(chapter, store, {
      energyMass: (state) => formatKilograms(massOf(state)),
      energyPower: unlessTooHeavy((state) =>
        formatKilowatts(hoverPowerKw(massOf(state), state.motors)),
      ),
      energyMinutes: unlessTooHeavy((state) =>
        formatMinutes(hoverMinutes(massOf(state), state.batteryKg, state.motors)),
      ),
      energyRatio: (state) => formatTimesWeight(fullThrustKgf(state.motors) / massOf(state)),
    }),
  ]);
}

function mountFailure(root: Document, store: HoverboardStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'failure'), store, {
    failureBusiest: (state) => formatPercent(busiestShare(flightOf(state))),
    failurePower: (state) => formatPower(flightOf(state).powerW),
  });
}

export function mountHoverboardUi(root: Document, store: HoverboardStore): Disposer {
  return disposeAll([
    mountLift(root, store),
    mountBalance(root, store),
    mountMoving(root, store),
    mountEnergy(root, store),
    mountFailure(root, store),
  ]);
}
