import { t } from '@core/i18n';
import type { LocalLook } from '../ids';
import { TARIFA_RUN, circumstancesOf, lookAt, secondsToDark } from '../model';
import { timeLeftText } from './format';

const FEELS = [
  [0.75, 'unnoticed'],
  [0.97, 'thin'],
  [0.999, 'overcast'],
] as const;

const AFTERWARDS = { unnoticed: 'after', falling: 'rising' } as const;

export function lookAtTarifa(ut: number): LocalLook {
  return lookAt(TARIFA_RUN.event, TARIFA_RUN.place, ut);
}

export function isOver(ut: number): boolean {
  return ut > (circumstancesOf(TARIFA_RUN.event, TARIFA_RUN.place).dark?.to ?? Infinity);
}

export function countdownText(ut: number): string {
  if (isOver(ut)) return t('units.darkOver');
  const left = secondsToDark(ut);
  return left > 0 ? timeLeftText(left) : t('units.darkNow');
}

export function feelText(ut: number): string {
  const { covered, dark } = lookAtTarifa(ut);
  if (dark) return t('units.feel.twilight');
  const feel = FEELS.find(([below]) => covered < below)?.[1] ?? 'falling';
  if (isOver(ut) && (feel === 'unnoticed' || feel === 'falling')) {
    return t(`units.feel.${AFTERWARDS[feel]}`);
  }
  return t(`units.feel.${feel}`);
}
