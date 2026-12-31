import { BufferAttribute, BufferGeometry, Points } from 'three';
import type { ShaderMaterial } from 'three';
import { clamp } from '@core/math';
import type { StarCatalogue } from '../../geometry/starData';
import { starOn } from '../../stage';
import { STARS_M } from '../constants';

const FULL_MAGNITUDE = 2.6;
const PER_MAGNITUDE = 0.72;
const BLUEST = [0.72, 0.83, 1] as const;
const WHITE = [1, 0.97, 0.94] as const;
const REDDEST = [1, 0.72, 0.48] as const;
const WHITE_AT = 0.45;
const GOLDEN = 0.618034;

function tintOf(colour: number): number[] {
  const cool = clamp((WHITE_AT - colour) / 0.75, 0, 1);
  const warm = clamp((colour - WHITE_AT) / 1.25, 0, 1);
  return WHITE.map((white, index) =>
    colour < WHITE_AT
      ? white + (BLUEST[index] - white) * cool
      : white + (REDDEST[index] - white) * warm,
  );
}

export function starPoints(stars: StarCatalogue, material: ShaderMaterial): Points {
  const { count, rightAscensionDeg, declinationDeg, magnitude, colour } = stars;
  const places = new Float32Array(count * 3);
  const tints = new Float32Array(count * 3);
  const shines = new Float32Array(count * 2);
  for (let index = 0; index < count; index += 1) {
    const star = {
      rightAscensionDeg: rightAscensionDeg[index],
      declinationDeg: declinationDeg[index],
    };
    starOn(star)
      .multiplyScalar(STARS_M)
      .toArray(places, index * 3);
    tints.set(tintOf(colour[index]), index * 3);
    shines.set(
      [Math.exp((FULL_MAGNITUDE - magnitude[index]) * PER_MAGNITUDE), (index * GOLDEN) % 1],
      index * 2,
    );
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(places, 3));
  geometry.setAttribute('aTint', new BufferAttribute(tints, 3));
  geometry.setAttribute('aShine', new BufferAttribute(shines, 2));
  const points = new Points(geometry, material);
  points.name = 'stars';
  points.frustumCulled = false;
  return points;
}
