const FROM_Z = -3600;
const GAP_M = 400;
const EAST_M = [
  617, 613, 594, 519, 399, 275, 149, 25, -100, -225, -360, -557, -779, -1002, -1222, -1394, -1523,
  -1651, -1777, -1906, -2056, -2265,
] as const;

export const ROAD = { half: 5.3, edge: 3.75, bedM: 9 } as const;

const weightsAt = (t: number) => [
  (1 - t) ** 3 / 6,
  (3 * t ** 3 - 6 * t ** 2 + 4) / 6,
  (-3 * t ** 3 + 3 * t ** 2 + 3 * t + 1) / 6,
  t ** 3 / 6,
];

export function roadX(z: number): number {
  const along = Math.min(Math.max((z - FROM_Z) / GAP_M, 1), EAST_M.length - 2.001);
  const first = Math.floor(along);
  return weightsAt(along - first).reduce(
    (sum, weight, step) => sum + weight * EAST_M[first - 1 + step],
    0,
  );
}

const SLOPE_STEP_M = 4;

export function roadSlope(z: number): number {
  return (roadX(z + SLOPE_STEP_M) - roadX(z - SLOPE_STEP_M)) / (2 * SLOPE_STEP_M);
}

export function besideRoad(z: number, offM: number): readonly [x: number, z: number] {
  const slope = roadSlope(z);
  const long = Math.hypot(1, slope);
  return [roadX(z) + offM / long, z - (offM * slope) / long];
}

export const ROAD_GLSL = /* glsl */ `
const float ROAD_EAST[${EAST_M.length}] = float[](${EAST_M.map((east) => east.toFixed(1)).join(', ')});
float roadX(float z) {
  float along = clamp((z - ${FROM_Z.toFixed(1)}) / ${GAP_M.toFixed(1)}, 1., ${(EAST_M.length - 2.001).toFixed(3)});
  int first = int(along);
  float t = along - float(first);
  vec4 w = vec4((1. - t) * (1. - t) * (1. - t), 3. * t * t * t - 6. * t * t + 4., -3. * t * t * t + 3. * t * t + 3. * t + 1., t * t * t) / 6.;
  return dot(w, vec4(ROAD_EAST[first - 1], ROAD_EAST[first], ROAD_EAST[first + 1], ROAD_EAST[first + 2]));
}
vec2 roadAt(vec2 p) {
  float slope = (roadX(p.y + 4.) - roadX(p.y - 4.)) / 8.;
  float long_ = sqrt(1. + slope * slope);
  float off = (p.x - roadX(p.y)) / long_;
  return vec2(off, p.y + off * slope / long_);
}
`;
