import { buildEffects } from './effects';
import { buildSpare } from './internals/spare';
import { buildRobots } from './robot';
import type { PartBuilders } from './types';
import { buildWorld } from './world';

export const ACTIVE_BUILDERS: PartBuilders = {
  world: buildWorld,
  robots: buildRobots,
  spare: buildSpare,
  effects: buildEffects,
};
