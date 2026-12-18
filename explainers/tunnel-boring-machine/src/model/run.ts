import { clamp } from '@core/math';
import type { PressureReading, RunReading, SoilId } from '../ids';
import { ADVANCE_MM_PER_MIN, RING, SHIELD_LENGTH_M } from './constants';
import { lumpsAt, plugAt } from './breakthrough';
import { faceResponse, faceState, supportKpa, supportWindow } from './pressure';
import { jackStrokes, ringsBuiltAt, segmentPose } from './ring';
import { axisYAt, faceSoilAt, surfaceAt } from './route';
import { thrustAt } from './thrust';
import {
  FACE_CHECK,
  NEAR_WALL_S,
  advanceAt,
  daylightAt,
  distanceAt,
  headAngleAt,
  headRpmAt,
  inOverhaul,
  mudAt,
  paceAt,
  personInChamber,
  phaseAt,
  realSecondsAt,
  releaseShareAt,
  travelAt,
} from './timeline';

function pressureAt(s: number, soil: SoilId, share: number, open: boolean): PressureReading {
  const distance = distanceAt(s);
  const window = supportWindow(Math.max(distance, 0), soil);
  const released = s >= NEAR_WALL_S;
  const fill = released ? releaseShareAt(s) : 1;
  const faceKpa = open ? 0 : supportKpa(window, share) * fill;
  return {
    ...window,
    waterKpa: window.waterKpa * fill,
    faceKpa,
    share,
    state: faceState(share, released, open),
    chamberFill: fill,
  };
}

function cuttingAdvance(s: number, advance: number | null): number {
  if (phaseAt(s) === 'intoShaft') return 0;
  return advance ?? ADVANCE_MM_PER_MIN;
}

function isPushing(s: number): boolean {
  const phase = phaseAt(s);
  const checking = phase === 'lastMetres' && s >= FACE_CHECK.stop[0];
  return phase !== 'build' && !inOverhaul(s) && !checking;
}

export function runAt(s: number, soil: SoilId, share: number): RunReading {
  const distance = distanceAt(s);
  const plug = plugAt(s);
  const pressure = pressureAt(s, soil, share, plug.open);
  const advance = advanceAt(s);
  const inGround = clamp((SHIELD_LENGTH_M + Math.min(distance, 0)) / SHIELD_LENGTH_M, 0, 1);
  return {
    phase: phaseAt(s),
    realSeconds: realSecondsAt(s),
    distance,
    travel: travelAt(s),
    axisY: axisYAt(distance),
    surface: surfaceAt(distance),
    headAngle: headAngleAt(s),
    headRpm: headRpmAt(s),
    advance,
    pace: paceAt(s),
    overhaul: inOverhaul(s),
    faceCheck: personInChamber(s),
    jackStrokes: jackStrokes(s),
    segments: Array.from({ length: RING.segments }, (_, index) => segmentPose(index, s)),
    ringsBuilt: ringsBuiltAt(s),
    pressure,
    response: faceResponse(share),
    thrust: thrustAt(
      pressure.faceKpa,
      distance,
      cuttingAdvance(s, advance),
      isPushing(s),
      inGround,
    ),
    plug,
    lumps: lumpsAt(s),
    mud: mudAt(s),
    daylight: daylightAt(s),
    faceSoil: faceSoilAt(distance, soil),
  };
}
