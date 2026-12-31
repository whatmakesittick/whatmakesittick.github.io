import { Matrix3, Vector3 } from 'three';
import type { Site } from '../../ids';
import { dipoleOn, siteOn } from '../stage';

const POLE = dipoleOn({ latitude: 90, turnDeg: 0 });

export function earthToField(sun: Site): Matrix3 {
  const sunward = siteOn(sun);
  const dusk = new Vector3().crossVectors(POLE, sunward).normalize();
  const north = new Vector3().crossVectors(sunward, dusk);
  return new Matrix3().set(
    -sunward.x,
    -sunward.y,
    -sunward.z,
    north.x,
    north.y,
    north.z,
    dusk.x,
    dusk.y,
    dusk.z,
  );
}
