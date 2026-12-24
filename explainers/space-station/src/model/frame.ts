export type StationPoint = readonly [forward: number, starboard: number, nadir: number];
export type ScenePoint = readonly [x: number, y: number, z: number];

export function toScene([forward, starboard, nadir]: StationPoint): ScenePoint {
  return [forward, -nadir, starboard];
}
