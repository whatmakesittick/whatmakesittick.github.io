import { toRadians } from '@core/math';
import type { Plan } from '../../../ids';
import { HOUSE, HOUSE_AT } from '../../../model';

const TURN = toRadians(HOUSE.turnDeg);

export function placeInYard([x, z]: Plan): Plan {
  return [
    HOUSE_AT[0] + x * Math.cos(TURN) + z * Math.sin(TURN),
    HOUSE_AT[1] + z * Math.cos(TURN) - x * Math.sin(TURN),
  ];
}
