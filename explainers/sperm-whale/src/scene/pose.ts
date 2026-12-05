import { wrapInto } from '@core/math';
import { glideEnvelope } from '../model/gait';
import { rockingAt } from '../model/motion';
import type { Rocking } from '../model/motion';
import { STROKE_PERIOD_S } from '../model/motion';
import { REST_SINK_M } from '../model/layout';
import { realSeconds } from '../model/timeMap';
import type { DiveReading } from '../ids';

export interface StrokeClocks {
  strokeCycles: number;
  boutSeconds: number;
}

export interface StrokeInputs {
  phase: number;
  amplitude: number;
}

export interface WhalePose {
  position: readonly [x: number, y: number, z: number];
  yaw: number;
  pitch: number;
  roll: number;
  stroke: StrokeInputs;
  rocking: Rocking;
}

export const EULER_ORDER = 'YZX';

export function restingClocks(units: number): StrokeClocks {
  return { strokeCycles: realSeconds(units) / STROKE_PERIOD_S, boutSeconds: 0 };
}

export function advanceClocks(
  clocks: StrokeClocks,
  deltaSeconds: number,
  periodS: number,
): StrokeClocks {
  return {
    strokeCycles: clocks.strokeCycles + deltaSeconds / periodS,
    boutSeconds: clocks.boutSeconds + deltaSeconds,
  };
}

export function strokeInputs(clocks: StrokeClocks, dive: DiveReading): StrokeInputs {
  const envelope = glideEnvelope(clocks.boutSeconds, dive.gait.glideShare);
  return {
    phase: wrapInto(clocks.strokeCycles, 1),
    amplitude: dive.gait.amplitude * envelope,
  };
}

export function whalePose(dive: DiveReading, clocks: StrokeClocks): WhalePose {
  const stroke = strokeInputs(clocks, dive);
  const rocking = rockingAt(stroke.phase, stroke.amplitude);
  return {
    position: [dive.x, -dive.depthM - REST_SINK_M, dive.z],
    yaw: dive.headingRad,
    pitch: dive.pitchRad + rocking.pitchRad,
    roll: dive.rollRad,
    stroke,
    rocking,
  };
}
