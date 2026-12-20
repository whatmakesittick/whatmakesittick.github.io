import { buildEffects } from './effects';
import { buildSpare } from './internals/spare';
import type { PartBuilders } from './types';
import { buildWorld } from './world';

export const ACTIVE_BUILDERS: Partial<PartBuilders> = {
  world: buildWorld,
  spare: buildSpare,
  effects: buildEffects,
};
