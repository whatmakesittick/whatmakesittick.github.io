import { buildRoadside } from './roadside';
import type { Thing, ThingContext } from './thing';

export type { Thing, ThingContext } from './thing';

export function buildThings(context: ThingContext): readonly Thing[] {
  return [buildRoadside(context)];
}
