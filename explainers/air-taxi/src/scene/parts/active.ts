import { buildAirframe } from './airframe';
import { buildEffects } from './effects';
import { buildPropulsion } from './propulsion';
import { buildWorld } from './world';
import type { PartBuilders } from './types';

export const ACTIVE_BUILDERS: PartBuilders = {
  airframe: buildAirframe,
  propulsion: buildPropulsion,
  world: buildWorld,
  effects: buildEffects,
};
