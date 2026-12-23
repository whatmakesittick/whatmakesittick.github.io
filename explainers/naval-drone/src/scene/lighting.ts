import { aimLights } from '@core/scene/lighting';
import type { Lighting, LightName } from '@core/scene/lighting';
import { LIGHT_RIG } from './constants';

export function navalDroneLight(lighting: Pick<Lighting, LightName>): () => void {
  return aimLights(
    lighting,
    { ...LIGHT_RIG, key: { ...LIGHT_RIG.key, direction: LIGHT_RIG.sun } },
    LIGHT_RIG.distance,
  );
}
