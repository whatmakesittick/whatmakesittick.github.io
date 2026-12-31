import type { ColumnId } from '../ids';

export interface AshColumn {
  readonly topM: number;
  readonly umbrellaRadius: number;
}

export const COLUMN_FOOT_RADIUS = 3;
export const COLUMN_WIDENING = 0.125;
export const UMBRELLA_SHARE = 0.12;
export const COLUMN_MARK_M = 10_000;

export const COLUMNS: Readonly<Record<ColumnId, AshColumn>> = {
  helens: { topM: 24_000, umbrellaRadius: 90 },
  pinatubo: { topM: 35_000, umbrellaRadius: 130 },
};
