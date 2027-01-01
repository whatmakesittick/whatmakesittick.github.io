import { CustomBlending, Matrix3, OneFactor, OneMinusSrcAlphaFactor, Points } from 'three';
import type { Scene } from 'three';
import type { Site } from '../../../ids';
import { siteOn } from '../../stage';
import { LAYERS } from '../constants';
import { GLOWING, drawn, geometryOf, quad, shaded, unpicked } from '../context';
import type { FieldContext } from '../context';
import { earthToField } from '../frame';
import { readBrightStars } from '../geometry/brightStars';
import { globeTexture } from '../geometry/globe';
import { EARTH_FRAGMENT, EARTH_VERTEX, STARS_FRAGMENT, STARS_VERTEX } from '../shaders/earth';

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

export function buildStars(context: FieldContext, scene: Scene, sun: Site): void {
  const toField = earthToField(sun);
  const stars = readBrightStars();
  const places = stars.flatMap(({ over }) => [...siteOn(over).applyMatrix3(toField)]);
  const looks = stars.flatMap(({ magnitude, colour }) => [magnitude, colour]);
  const geometry = geometryOf({ position: [3, places], aLook: [2, looks] }, []);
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
