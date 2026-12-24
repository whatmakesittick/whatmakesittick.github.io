import { CatmullRomCurve3, Vector3 } from 'three';
import { clamp } from '@core/math';

export interface Frame {
  readonly center: Vector3;
  readonly tangent: Vector3;
  readonly inner: Vector3;
  readonly side: Vector3;
}

export interface Path {
  readonly length: number;
  at(distance: number, frame: Frame): void;
}

const CURVE_STEPS = 48;

export const createFrame = (): Frame => ({
  center: new Vector3(),
  tangent: new Vector3(),
  inner: new Vector3(),
  side: new Vector3(),
});

function squareTo(axis: Vector3, tangent: Vector3): Vector3 {
  return axis.addScaledVector(tangent, -axis.dot(tangent)).normalize();
}

export const straightPath = (length: number): Path => ({
  length,
  at: (distance, { center, tangent, inner, side }) => {
    center.set(0, distance, 0);
    tangent.set(0, 1, 0);
    inner.set(0, 0, -1);
    side.set(-1, 0, 0);
  },
});

export function curvePath(points: readonly Vector3[], up: Vector3): Path {
  const curve = new CatmullRomCurve3([...points], false, 'centripetal');
  const frames = Array.from({ length: CURVE_STEPS + 1 }, createFrame);
  frames.forEach((frame, step) => {
    curve.getPointAt(step / CURVE_STEPS, frame.center);
    curve.getTangentAt(step / CURVE_STEPS, frame.tangent);
    const before = step === 0 ? up : frames[step - 1].inner;
    squareTo(frame.inner.copy(before), frame.tangent);
    frame.side.crossVectors(frame.tangent, frame.inner);
  });
  const length = curve.getLength();
  return {
    length,
    at: (distance, frame) => {
      const place = clamp(distance / length, 0, 1) * CURVE_STEPS;
      const index = Math.min(Math.floor(place), CURVE_STEPS - 1);
      const share = place - index;
      const from = frames[index];
      const to = frames[index + 1];
      (['center', 'tangent', 'inner', 'side'] as const).forEach((key) =>
        frame[key].lerpVectors(from[key], to[key], share),
      );
    },
  };
}
