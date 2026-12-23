import { aimLights } from '@core/scene/lighting';
import type { Lighting, LightName } from '@core/scene/lighting';
import { LIGHT_RIG } from './constants';

export function cherryFlavorLight(lighting: Pick<Lighting, LightName>): () => void {
  return aimLights(lighting, LIGHT_RIG, LIGHT_RIG.distance);
}
