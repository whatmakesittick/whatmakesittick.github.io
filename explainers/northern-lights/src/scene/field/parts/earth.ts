import { CustomBlending, Matrix3, OneFactor, OneMinusSrcAlphaFactor, Points, Vector3 } from 'three';
import type { Scene } from 'three';
import { FULL_TURN } from '@core/math';
import { seededRandom } from '@core/random';
import type { Site } from '../../../ids';
import { LAYERS } from '../constants';
import { GLOWING, drawn, geometryOf, quad, shaded, unpicked } from '../context';
import type { FieldContext } from '../context';
import { earthToField } from '../frame';
import { globeTexture } from '../geometry/globe';
import { EARTH_FRAGMENT, EARTH_VERTEX, STARS_FRAGMENT, STARS_VERTEX } from '../shaders/earth';

const STARS = { count: 2600, seed: 226, rare: 7 } as const;

export function buildEarth(context: FieldContext, scene: Scene): (sun: Site) => void {
  const uToEarth = { value: new Matrix3() };
  const uLand = { value: context.tracker.track(globeTexture()) };
  const material = shaded(
    context,
    { uToEarth, uLand },
    {
      vertexShader: EARTH_VERTEX,
      fragmentShader: EARTH_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    },
  );
  scene.add(drawn(context, quad(), material, 'earth', LAYERS.earth));
  return (sun) => {
    uToEarth.value.copy(earthToField(sun)).transpose();
  };
}

export function buildStars(context: FieldContext, scene: Scene): void {
  const random = seededRandom(STARS.seed);
  const [places, bright]: [number[], number[]] = [[], []];
  for (let star = 0; star < STARS.count; star += 1) {
    const turn = random() * FULL_TURN;
    const rise = 2 * random() - 1;
    const wide = Math.sqrt(1 - rise * rise);
    places.push(...new Vector3(wide * Math.cos(turn), rise, wide * Math.sin(turn)));
    bright.push(random() ** STARS.rare, random());
  }
  const geometry = geometryOf({ position: [3, places], aBright: [2, bright] }, []);
  geometry.setIndex(null);
  const material = shaded(
    context,
    {},
    { vertexShader: STARS_VERTEX, fragmentShader: STARS_FRAGMENT, ...GLOWING },
  );
  const points = unpicked(new Points(context.tracker.track(geometry), material), LAYERS.stars);
  points.name = 'stars';
  scene.add(points);
}
