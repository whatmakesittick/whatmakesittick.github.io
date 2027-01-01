import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, Points } from 'three';
import { clamp } from '@core/math';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { StarCatalogue } from '../../geometry/starData';
import { starOn } from '../../stage';
import { LAYERS, STARS_M } from '../constants';
import { STARS_FRAGMENT, STARS_VERTEX } from '../shaders/stars';
import { shaded } from './context';
import type { GroundContext } from './context';

const FULL_MAGNITUDE = 2.45;
const PER_MAGNITUDE = 0.92;
const BLUEST = [0.72, 0.83, 1] as const;
const WHITE = [1, 0.97, 0.94] as const;
const REDDEST = [1, 0.72, 0.48] as const;
const WHITE_AT = 0.45;
const REACH = { cool: 0.75, warm: 1.25 } as const;
const GOLDEN = 0.618034;

function tintOf(colour: number): number[] {
  const cool = clamp((WHITE_AT - colour) / REACH.cool, 0, 1);
  const warm = clamp((colour - WHITE_AT) / REACH.warm, 0, 1);
  return WHITE.map((white, index) =>
    colour < WHITE_AT
      ? white + (BLUEST[index] - white) * cool
      : white + (REDDEST[index] - white) * warm,
  );
}

function starGeometry(stars: StarCatalogue): BufferGeometry {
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
    const shine = Math.exp((FULL_MAGNITUDE - magnitude[index]) * PER_MAGNITUDE);
    shines.set([shine, (index * GOLDEN) % 1], index * 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(places, 3));
  geometry.setAttribute('aTint', new BufferAttribute(tints, 3));
  geometry.setAttribute('aShine', new BufferAttribute(shines, 2));
  return geometry;
}

export interface Stars {
  readonly root: Group;
  dress(catalogue: StarCatalogue): void;
}

export function buildStars(context: GroundContext): Stars {
  const root = new Group();
  const material = shaded(context, UNDIMMED_GROUP, {
    vertexShader: STARS_VERTEX,
    fragmentShader: STARS_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  return {
    root,
    dress(catalogue) {
      const points = new Points(context.tracker.track(starGeometry(catalogue)), material);
      points.name = 'stars';
      points.frustumCulled = false;
      points.renderOrder = LAYERS.stars;
      root.add(points);
    },
  };
}
