import { lerp, smoothstep } from '@core/math';
import type { LandAt } from '../../ids';
import { HOUSE, HOUSE_AT } from '../../model';
import { f } from '../shaders/text';

const LEVEL = { from: 15, to: 34 } as const;
const LAWN = { from: 17, to: 27, shorn: 0.34 } as const;
const PAVED = { slab: [6.3, 4.5], drive: { x: -4.2, half: 1.9, from: 4, to: 24 } } as const;

export function yardShare(x: number, z: number): number {
  return 1 - smoothstep(Math.hypot(x - HOUSE_AT[0], z - HOUSE_AT[1]), LEVEL.from, LEVEL.to);
}

export function withYard(wild: LandAt): LandAt {
  const level = wild(...HOUSE_AT);
  return (x, z) => {
    const share = yardShare(x, z);
    return share > 0 ? lerp(wild(x, z), level, share) : wild(x, z);
  };
}

const [EAST, SOUTH] = HOUSE_AT;
const TURN = (HOUSE.turnDeg * Math.PI) / 180;

export const YARD_GLSL = /* glsl */ `
const vec2 HOUSE_AT = vec2(${f(EAST)}, ${f(SOUTH)});
const vec2 HOUSE_TURN = vec2(${f(Math.cos(TURN))}, ${f(Math.sin(TURN))});
vec2 inHouse(vec2 p) {
  vec2 q = p - HOUSE_AT;
  return vec2(q.x * HOUSE_TURN.x - q.y * HOUSE_TURN.y, q.x * HOUSE_TURN.y + q.y * HOUSE_TURN.x);
}
vec2 outOfHouse(vec2 q) {
  return HOUSE_AT + vec2(q.x * HOUSE_TURN.x + q.y * HOUSE_TURN.y, q.y * HOUSE_TURN.x - q.x * HOUSE_TURN.y);
}
float yardShare(vec2 p) { return 1. - smoothstep(${f(LEVEL.from)}, ${f(LEVEL.to)}, distance(p, HOUSE_AT)); }
float driveAt(vec2 q) {
  return max(abs(q.x - ${f(PAVED.drive.x)} - .35 * sin(q.y * .21)) - ${f(PAVED.drive.half)}, max(${f(PAVED.drive.from)} - q.y, q.y - ${f(PAVED.drive.to)}));
}
float slabAt(vec2 q) {
  vec2 off = abs(q) - vec2(${f(PAVED.slab[0])}, ${f(PAVED.slab[1])});
  return max(off.x, off.y);
}
float lawnAt(vec2 p) {
  float away = distance(p, HOUSE_AT);
  if (away > ${f(LAWN.to)}) return 1.;
  vec2 q = inHouse(p);
  float bare = min(slabAt(q), driveAt(q));
  return mix(${f(LAWN.shorn)}, 1., smoothstep(${f(LAWN.from)}, ${f(LAWN.to)}, away)) * smoothstep(0., .35, bare);
}
`;
