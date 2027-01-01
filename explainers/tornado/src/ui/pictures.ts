import { GUST_RANGE } from '../model/damage';
import { SPREAD_RANGE } from '../model/funnel';
import { RING_RANGE, SWIRL_RANGE } from '../model/vortex';
import { SHEAR_RANGE } from '../model/wind';
import type { Change, TornadoStore, TornadoStoreState } from '../state';

const OTHER_PICTURES: readonly Change[] = [
  { preset: 'storm', shearMs: SHEAR_RANGE.min },
  { preset: 'spin', ringM: RING_RANGE.min },
  { preset: 'spin', ringM: RING_RANGE.max },
  { preset: 'funnel', spreadC: SPREAD_RANGE.min },
  { preset: 'funnel', spreadC: SPREAD_RANGE.max },
  { preset: 'inside', stand: 'inside', swirl: SWIRL_RANGE.min },
  { preset: 'inside', stand: 'compare', record: 'elReno' },
  { preset: 'house', gustKmh: GUST_RANGE.min },
  { preset: 'house', gustKmh: GUST_RANGE.max },
];

export function everyPicture(store: TornadoStore): readonly TornadoStoreState[] {
  const now = store.getState();
  return [
    ...store.rehearse().map((moment) => ({ ...moment, held: false })),
    ...OTHER_PICTURES.map((change) => ({ ...now, held: true, ...change })),
  ];
}
