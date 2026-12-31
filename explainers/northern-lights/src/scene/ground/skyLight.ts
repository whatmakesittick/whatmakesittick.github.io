import { Color, Vector3 } from 'three';
import { clamp, lerp } from '@core/math';
import { EARTH_KM } from '../../model';
import { FOOT_KM, HEART_FIELDS, ORIGIN_KM, STRIDE } from '../aurora';
import type { Aurora } from '../aurora';

const RISE_FIELD = 4;
const LEAST_KM = 60;
const HORIZON = { start: -0.01, end: 0.12 } as const;

type Hearts = Pick<Aurora, 'hearts' | 'toneOfHeart'>;

export function lightOnGround(aurora: Hearts, site: Vector3, normal: Vector3): Color {
  const { places, count } = aurora.hearts;
  const from = site.clone().multiplyScalar(EARTH_KM).sub(ORIGIN_KM);
  const up = site.clone().normalize();
  const way = new Vector3();
  const light = new Color(0, 0, 0);
  const tone = new Color();
  for (let heart = 0; heart < count; heart += 1) {
    const place = heart * HEART_FIELDS;
    way.fromArray(places, place).sub(from);
    const away = Math.max(way.length(), LEAST_KM);
    way.divideScalar(away);
    const seen = clamp((way.dot(up) - HORIZON.start) / (HORIZON.end - HORIZON.start), 0, 1);
    const facing = Math.max(way.dot(normal), 0) * seen;
    if (facing === 0) continue;
    const power = (places[place + 3] * facing) / (away * away * Math.PI);
    light.add(aurora.toneOfHeart(heart, tone).multiplyScalar(power));
  }
  return light;
}

export function onCurtain(
  aurora: Pick<Aurora, 'points' | 'pointAt'>,
  alongKm: number,
  heightKm: number,
  into: Vector3,
): Vector3 {
  const { points } = aurora;
  const point = aurora.pointAt(alongKm);
  const first = Math.floor(point);
  const [here, next] = [first * STRIDE, (first + 1) * STRIDE];
  const up = heightKm - FOOT_KM;
  const at = (axis: number) => {
    const [foot, rise] = [axis, RISE_FIELD + axis].map((field) =>
      lerp(points[here + field], points[next + field], point - first),
    );
    return foot + rise * up;
  };
  return into.set(at(0), at(1), at(2)).add(ORIGIN_KM).divideScalar(EARTH_KM);
}
