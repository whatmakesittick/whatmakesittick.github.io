import { AdditiveBlending, Points } from 'three';
import { geometryOf, shaded, unpicked } from '../../field/context';
import { readBrightStars } from '../../field/geometry/brightStars';
import { siteOn } from '../../stage';
import { LAYERS } from '../constants';
import type { OrbitContext } from '../context';
import { STARS_FRAGMENT, STARS_VERTEX } from '../shaders/stars';

export function buildStars(context: OrbitContext): Points {
  const stars = readBrightStars();
  const geometry = geometryOf(
    {
      position: [3, stars.flatMap(({ over }) => [...siteOn(over)])],
      aLook: [2, stars.flatMap(({ magnitude, colour }) => [magnitude, colour])],
    },
    [],
  );
  geometry.setIndex(null);
  const material = shaded(
    context,
    {},
    {
      vertexShader: STARS_VERTEX,
      fragmentShader: STARS_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: AdditiveBlending,
    },
  );
  const points = unpicked(new Points(context.tracker.track(geometry), material), LAYERS.stars);
  points.name = 'stars';
  return points;
}
