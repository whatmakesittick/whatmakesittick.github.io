import { Matrix4, Quaternion, Vector3 } from 'three';
import { smoothstep } from '@core/math';

const ONE = new Vector3(1, 1, 1);

export const placeOf = (frame: Matrix4): Vector3 => new Vector3().setFromMatrixPosition(frame);

const turnOf = (frame: Matrix4): Quaternion => new Quaternion().setFromRotationMatrix(frame);

export function mixFrames(from: Matrix4, to: Matrix4, share: number): Matrix4 {
  return new Matrix4().compose(
    placeOf(from).lerp(placeOf(to), share),
    turnOf(from).slerp(turnOf(to), share),
    ONE,
  );
}

export function shifted(frame: Matrix4, by: Vector3): Matrix4 {
  return frame.clone().setPosition(placeOf(frame).add(by));
}

export interface Stage<T> {
  readonly from: number;
  readonly to: number;
  at(phase: number): T;
}

export function playStages<T>(
  stages: readonly Stage<T>[],
  phase: number,
  mix: (from: T, to: T, share: number) => T,
): T {
  const next = stages.findIndex(({ from }) => phase < from);
  if (next === 0) return stages[0].at(phase);
  const now = stages[next < 0 ? stages.length - 1 : next - 1];
  if (next < 0 || phase <= now.to) return now.at(phase);
  const { from, at } = stages[next];
  return mix(now.at(phase), at(phase), smoothstep(phase, now.to, from));
}
