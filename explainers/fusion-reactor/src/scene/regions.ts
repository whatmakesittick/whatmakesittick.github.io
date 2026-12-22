import type { Box3 } from 'three';
import { localRegions } from '@core/scene/regions';
import type { RegionId } from '../ids';
import { REGION_BOXES } from '../model';

export const regionBox: (id: RegionId) => Box3 = localRegions(REGION_BOXES);
