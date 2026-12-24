import { describe, expect, it } from 'vitest';
import { clamp, lerp } from '@core/math';
import { AIR_IDS, PACKING_IDS } from '../../ids';
import type { AirId, Point, Star } from '../../ids';
import { climbSpeedAt } from '../../model/flight';
import { longestBurn, starList } from '../../model/packing';
import { starPosition } from '../../model/starMotion';
import { STAR_MOTION } from './starShader';

const DELAYS_S = [2, 5.5, 9];
const AGES = [0, 0.05, 0.3, 0.7, 1, 1.05];
const CLOSE_M = 3;

const BODY = STAR_MOTION.slice(STAR_MOTION.indexOf('vec3 starAt'));

function literal(line: string, index = 0): number {
  const found = BODY.split('\n').find((text) => text.trim().startsWith(line)) ?? '';
  return Number([...found.matchAll(/\d+\.\d{6}/g)][index]);
}

function starAt(
  { direction, speed: launched, size }: Star,
  age: number,
  climb: number,
  air: AirId,
) {
  const inAir = air === 'on' ? 1 : 0;
  const start = direction.map((share) => share * launched);
  start[1] += climb;
  const speed = Math.max(Math.hypot(...start), 1e-4);
  const burn = literal('float burn') * size;
  const t = clamp(age, 0, burn * 1.1);
  const drag = literal('float drag') / size;
  const braked =
    (Math.log(1 + drag * speed * t) / drag) * (1 - (literal('float braked') * t) / burn);
  const free = Math.max(age, 0);
  const far = lerp(speed * free, braked, inAir);
  const [thin, thick, power] = [0, 1, 2].map((index) => literal('float fall', index));
  const fall = lerp(thin * free * free, thick * free ** power, inAir);
  const [x, y, z] = start.map((share) => (share / speed) * far);
  return [x, y - fall, z] as Point;
}

describe('the star motion in the shader', () => {
  it('puts every star where the model puts it', () => {
    PACKING_IDS.forEach((packing) =>
      DELAYS_S.forEach((delay) =>
        AIR_IDS.forEach((air) =>
          AGES.forEach((share) => {
            const age = share * longestBurn(packing);
            const shellSpeed = climbSpeedAt(delay);
            starList(packing).forEach((star) => {
              const wanted = starPosition(star, age, { shellSpeed, air });
              starAt(star, age, shellSpeed, air).forEach((value, axis) =>
                expect(value).toBeCloseTo(wanted[axis], CLOSE_M),
              );
            });
          }),
        ),
      ),
    );
  });
});
