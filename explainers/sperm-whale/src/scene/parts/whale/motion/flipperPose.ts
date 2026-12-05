import { Euler, Quaternion, Vector3 } from 'three';
import { FULL_TURN, toRadians } from '@core/math';

interface Heading {
  readonly azimuthRad: number;
  readonly elevationRad: number;
}

interface Swing {
  readonly amplitudeRad: number;
  readonly peakTurn: number;
}

const HELD_OUT: Heading = { azimuthRad: toRadians(60), elevationRad: toRadians(-35) };
const TUCKED: Heading = { azimuthRad: toRadians(4), elevationRad: toRadians(-10) };
const STROKE_DROOP: Swing = { amplitudeRad: toRadians(2.5), peakTurn: 81 / 360 };
const STROKE_SWEEP: Swing = { amplitudeRad: toRadians(3.5), peakTurn: 265 / 360 };
const STROKE_PITCH: Swing = { amplitudeRad: toRadians(2.5), peakTurn: 265 / 360 };
const TINY = 1e-6;

export interface AxisTurn {
  readonly axis: Vector3;
  angle: number;
}

const identity = new Quaternion();
const target = new Vector3();
const posed = new Quaternion();
const swing = new Quaternion();
const euler = new Euler();

function headingVector(heading: Heading, sign: number, out: Vector3): Vector3 {
  const flat = Math.cos(heading.elevationRad);
  return out.set(
    -flat * Math.cos(heading.azimuthRad),
    Math.sin(heading.elevationRad),
    sign * flat * Math.sin(heading.azimuthRad),
  );
}

function swingAt(swingSpec: Swing, phase: number, amplitude: number): number {
  return amplitude * swingSpec.amplitudeRad * Math.cos(FULL_TURN * (phase - swingSpec.peakTurn));
}

export function flipperTurn(
  restAxis: Vector3,
  sign: number,
  flipper: number,
  phase: number,
  amplitude: number,
  out: AxisTurn,
): AxisTurn {
  headingVector(flipper >= 0 ? HELD_OUT : TUCKED, sign, target);
  swing.setFromUnitVectors(restAxis, target);
  posed.copy(identity).slerp(swing, Math.abs(flipper));
  euler.set(
    sign * swingAt(STROKE_DROOP, phase, amplitude),
    sign * swingAt(STROKE_SWEEP, phase, amplitude),
    swingAt(STROKE_PITCH, phase, amplitude),
    'XYZ',
  );
  posed.multiply(swing.setFromEuler(euler));
  const half = Math.acos(Math.min(1, Math.abs(posed.w)));
  const flip = posed.w < 0 ? -1 : 1;
  const scale = Math.sin(half);
  out.angle = 2 * half;
  if (scale < TINY) out.axis.set(1, 0, 0);
  else out.axis.set((flip * posed.x) / scale, (flip * posed.y) / scale, (flip * posed.z) / scale);
  return out;
}
