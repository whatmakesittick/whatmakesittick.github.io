import { Matrix4, Vector3 } from 'three';
import { toRadians } from '@core/math';
import type { Site, Vec2 } from '../ids';
import {
  CHURCHILL,
  EARTH_KM,
  FLARE,
  FLARE_KM,
  KM_PER_DEGREE,
  RAY_LEAN_DEG,
  dipoleOf,
  siteOfDipole,
} from '../model';
import type { MagneticPlace, Star } from '../model';

const M_PER_KM = 1000;

export function azel(azimuthDeg: number, heightDeg: number): Vector3 {
  const [turn, height] = [toRadians(azimuthDeg), toRadians(heightDeg)];
  return new Vector3(
    Math.sin(turn) * Math.cos(height),
    Math.sin(height),
    -Math.cos(turn) * Math.cos(height),
  );
}

export function siteOn({ latitude, longitude }: Site, radii = 1): Vector3 {
  const [north, east] = [toRadians(latitude), toRadians(longitude)];
  return new Vector3(
    Math.cos(north) * Math.cos(east),
    Math.sin(north),
    -Math.cos(north) * Math.sin(east),
  ).multiplyScalar(radii);
}

export function radiiAt(heightKm: number): number {
  return 1 + heightKm / EARTH_KM;
}

function turnToGround({ latitude, longitude }: Site): Matrix4 {
  const [north, turn] = [toRadians(latitude), toRadians(longitude)];
  const east = new Vector3(-Math.sin(turn), 0, -Math.cos(turn));
  const up = siteOn({ latitude, longitude });
  const south = new Vector3(
    Math.sin(north) * Math.cos(turn),
    -Math.cos(north),
    -Math.sin(north) * Math.sin(turn),
  );
  return new Matrix4().makeBasis(east, up, south).transpose();
}

export function earthToGround(site: Site): Matrix4 {
  const metres = EARTH_KM * M_PER_KM;
  return new Matrix4()
    .makeTranslation(0, -metres, 0)
    .multiply(new Matrix4().makeScale(metres, metres, metres))
    .multiply(turnToGround(site));
}

export function starOn({ rightAscensionDeg, declinationDeg }: Star): Vector3 {
  return siteOn({ latitude: declinationDeg, longitude: rightAscensionDeg });
}

export function skyToGround(siderealDeg: number): Matrix4 {
  return turnToGround({ latitude: CHURCHILL.latitude, longitude: siderealDeg });
}

export function fieldToStage([sunward, north]: Vec2, dusk = 0): Vector3 {
  return new Vector3(-sunward, north, dusk);
}

const POLE_AXIS = siteOn(siteOfDipole({ latitude: 90, turnDeg: 0 }));
const TURN_START = siteOn(siteOfDipole({ latitude: 0, turnDeg: 0 }));
const TURN_QUARTER = siteOn(siteOfDipole({ latitude: 0, turnDeg: 90 }));

export function dipoleOn({ latitude, turnDeg }: MagneticPlace, radii = 1): Vector3 {
  const [north, turn] = [toRadians(latitude), toRadians(turnDeg)];
  return new Vector3()
    .addScaledVector(TURN_START, Math.cos(north) * Math.cos(turn))
    .addScaledVector(TURN_QUARTER, Math.cos(north) * Math.sin(turn))
    .addScaledVector(POLE_AXIS, Math.sin(north))
    .multiplyScalar(radii);
}

const ANCHOR = dipoleOf(FLARE);
const KM_PER_TURN = KM_PER_DEGREE * Math.cos(toRadians(ANCHOR.latitude));
const LEAN = Math.tan(toRadians(RAY_LEAN_DEG));

export function auroraPlace(eastKm: number, northKm: number, heightKm: number): Vector3 {
  const alongTheRay = northKm - LEAN * (heightKm - FLARE_KM);
  return dipoleOn(
    {
      latitude: ANCHOR.latitude + alongTheRay / KM_PER_DEGREE,
      turnDeg: ANCHOR.turnDeg + eastKm / KM_PER_TURN,
    },
    radiiAt(heightKm),
  );
}
