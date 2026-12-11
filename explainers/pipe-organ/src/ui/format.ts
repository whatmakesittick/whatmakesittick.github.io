import { formatFixed, formatNumber } from '@core/format';
import { currentLanguage, t } from '@core/i18n';
import { noteName } from '../model/scale';

const CM_PER_M = 100;
const PERCENT = 100;
const MS_PER_SECOND = 1000;
const PASCAL_STEP = 10;
const GRAM_STEP = 5;
const MS_STEP = 10;
const METRE_DIGITS = 1;
const LIST_SEPARATOR = ' · ';
const RANK_SEPARATOR = ' + ';

function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

function whole(value: number): string {
  return formatNumber(Math.round(value));
}

export function formatNote(midi: number): string {
  const { name, octave } = noteName(midi);
  return t('format.note', { name: t(`notes.${name}`), octave: formatNumber(octave) });
}

export function formatNoteHz(midi: number, hz: number): string {
  return t('format.noteHz', { note: formatNote(midi), hz: whole(hz) });
}

export function formatHz(hz: number): string {
  return t('format.hz', { hz: whole(hz) });
}

export function formatHzList(values: readonly number[]): string {
  return t('format.hzList', { values: values.map(whole).join(LIST_SEPARATOR) });
}

export function formatMm(mm: number): string {
  return t('format.mm', { mm: whole(mm) });
}

export function formatPascals(value: number): string {
  return t('format.pascals', { pascals: formatNumber(roundTo(value, PASCAL_STEP)) });
}

export function formatKg(kg: number): string {
  return t('format.kg', { kg: whole(kg) });
}

export function formatJetSpeed(metresPerSecond: number): string {
  return t('format.jetSpeed', { speed: whole(metresPerSecond) });
}

export function formatStillAir(): string {
  const speed = new Intl.NumberFormat(currentLanguage(), {
    style: 'unit',
    unit: 'meter-per-second',
  });
  return speed.format(0);
}

export function formatGrams(grams: number): string {
  return t('format.grams', { grams: formatNumber(roundTo(grams, GRAM_STEP)) });
}

export function formatMilliseconds(seconds: number): string {
  const ms = roundTo(seconds * MS_PER_SECOND, MS_STEP);
  return t('format.milliseconds', { ms: formatNumber(ms) });
}

export function formatPercent(share: number): string {
  return t('format.percent', { percent: whole(share * PERCENT) });
}

export function formatLength(metres: number): string {
  const cm = Math.round(metres * CM_PER_M);
  if (cm < CM_PER_M) return t('format.cm', { cm: formatNumber(cm) });
  return t('format.metres', { metres: formatFixed(metres, METRE_DIGITS) });
}

export function formatRanks(ratios: readonly number[]): string {
  return ratios.map((ratio) => t(`footage.r${ratio}`)).join(RANK_SEPARATOR);
}
