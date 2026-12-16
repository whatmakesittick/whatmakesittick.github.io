import type { Figure, FigureData } from '@core/figure';
import { decodeFigure } from '@core/figure';

const DROPPED_REGIONS = /^head:/;

export function decodeRider(data: FigureData): Figure {
  const regions = data.regions.map((region) =>
    DROPPED_REGIONS.test(region.name) ? { ...region, components: 0 } : region,
  );
  return decodeFigure({ ...data, regions });
}
