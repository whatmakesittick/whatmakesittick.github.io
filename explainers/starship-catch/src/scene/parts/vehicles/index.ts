import type { Steps } from '@core/scene/pacing';
import { emptyUnit } from '../context';
import type { PartContext, SceneUnit } from '../context';

// eslint-disable-next-line require-yield
export function* buildVehicles(_context: PartContext): Steps<SceneUnit> {
  return emptyUnit('vehicles');
}
