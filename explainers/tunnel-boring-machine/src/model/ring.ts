import { clamp, lerp, smoothstep, toRadians } from '@core/math';
import type { SegmentKind, SegmentPose } from '../ids';
import { BUILD, JACK_PAIRS, RING } from './constants';
import {
  BUILD_START_S,
  JACK_STROKE,
  KEY_INDEX,
  RING_BUILD_Z,
  RING_MID_RADIUS,
  SEGMENTS,
  jackPairsFor,
} from './layout';
import { BREAK_START_D, FACE_CHECK, PHASE_RANGES, distanceAt, phaseAt, travelAt } from './timeline';

export const SLOT_S = 3;
export const KEY_TIMES = { approach: 57, slide: 61, press: 71, closed: 72 } as const;
const SLOT = { retract: 0.6, pick: 1, turn: 2, seat: 2.4, press: 3 } as const;
const PICK_OFFSET_M = 2.5;
const SEATED_STROKE_TOTAL = JACK_STROKE.end - RING.width;
const LAST_RING_STROKE = JACK_STROKE.end - BREAK_START_D;
const LAST_RING_EASE: readonly [number, number] = [FACE_CHECK.stop[0], FACE_CHECK.stop[0] + 2];
const SHAFT_RETRACT: readonly [number, number] = [
  PHASE_RANGES.intoShaft[0],
  PHASE_RANGES.intoShaft[0] + 2,
];
const FEEDER = { y: -5.9, step: 0.7, z: -20, stack: 3 } as const;
const INVERT_AZIMUTH = Math.PI;
const FEEDER_RADIAL = RING_MID_RADIUS + FEEDER.y;

export function slotStart(index: number): number {
  return index === KEY_INDEX ? KEY_TIMES.approach : BUILD_START_S + SLOT_S * index;
}

function waiting(index: number, next: number): SegmentPose {
  const place = index - next;
  if (place >= FEEDER.stack)
    return { state: 'hidden', azimuth: INVERT_AZIMUTH, radial: 0, axial: 0, z: FEEDER.z };
  return {
    state: 'waiting',
    azimuth: INVERT_AZIMUTH,
    radial: FEEDER_RADIAL + FEEDER.step * place,
    axial: 0,
    z: FEEDER.z,
  };
}

function carried(index: number, local: number): SegmentPose {
  const azimuth = toRadians(SEGMENTS[index].azimuthDeg);
  const toPick = smoothstep(local, 0, SLOT.pick);
  const turn = smoothstep(local, SLOT.pick, SLOT.turn);
  const seat = smoothstep(local, SLOT.turn, SLOT.seat);
  return {
    state: seat >= 1 ? 'placed' : 'carried',
    azimuth: lerp(INVERT_AZIMUTH, azimuth, turn),
    radial: lerp(lerp(FEEDER_RADIAL, PICK_OFFSET_M, toPick), 0, seat),
    axial: 0,
    z: lerp(FEEDER.z, RING_BUILD_Z, toPick),
  };
}

function keyPose(s: number): SegmentPose {
  const azimuth = toRadians(SEGMENTS[KEY_INDEX].azimuthDeg);
  const toPick = smoothstep(s, KEY_TIMES.approach, KEY_TIMES.approach + SLOT.pick);
  const turn = smoothstep(s, KEY_TIMES.approach + SLOT.pick, KEY_TIMES.slide - 1);
  const seat = smoothstep(s, KEY_TIMES.slide - 1, KEY_TIMES.slide);
  const slide = clamp((s - KEY_TIMES.slide) / (KEY_TIMES.press - KEY_TIMES.slide), 0, 1);
  return {
    state: slide >= 1 ? 'placed' : 'carried',
    azimuth: lerp(INVERT_AZIMUTH, azimuth, turn),
    radial: lerp(lerp(FEEDER_RADIAL, PICK_OFFSET_M, toPick), 0, seat),
    axial: BUILD.keySlideM * (1 - slide),
    z: lerp(FEEDER.z, RING_BUILD_Z, toPick),
  };
}

function placedPose(index: number): SegmentPose {
  return {
    state: 'placed',
    azimuth: toRadians(SEGMENTS[index].azimuthDeg),
    radial: 0,
    axial: 0,
    z: RING_BUILD_Z,
  };
}

export function segmentPose(index: number, s: number): SegmentPose {
  const phase = phaseAt(s);
  if (phase === 'push') return waiting(index, 0);
  if (phase !== 'build')
    return { ...placedPose(index), z: RING_BUILD_Z - travelAt(s) + travelAt(KEY_TIMES.closed) };
  const start = slotStart(index);
  if (s < start) return waiting(index, currentSegment(s));
  if (index === KEY_INDEX) return keyPose(s);
  return s >= start + SLOT_S ? placedPose(index) : carried(index, s - start);
}

export function currentSegment(s: number): number {
  for (let index = 0; index < RING.segments; index += 1) {
    const end = index === KEY_INDEX ? KEY_TIMES.closed : slotStart(index) + SLOT_S;
    if (s < end) return index;
  }
  return RING.segments;
}

export function segmentsPlaced(s: number): number {
  if (phaseAt(s) === 'push') return 0;
  if (phaseAt(s) !== 'build') return RING.segments;
  return SEGMENTS.filter((_, index) => segmentPose(index, s).state === 'placed').length;
}

export function segmentKind(index: number): SegmentKind {
  return SEGMENTS[index].kind;
}

function buildStroke(pair: number, s: number): number {
  const owner = SEGMENTS.findIndex((_, index) => jackPairsFor(index).includes(pair));
  const start = slotStart(owner);
  const pressEnd = owner === KEY_INDEX ? KEY_TIMES.closed : start + SLOT_S;
  const pressStart = owner === KEY_INDEX ? KEY_TIMES.press : start + SLOT.seat;
  const retracted = lerp(
    JACK_STROKE.end,
    JACK_STROKE.retracted,
    smoothstep(s, start, start + SLOT.retract),
  );
  return lerp(retracted, SEATED_STROKE_TOTAL, smoothstep(s, pressStart, pressEnd));
}

export function jackStrokes(s: number): readonly number[] {
  const phase = phaseAt(s);
  const pairs = Array.from({ length: JACK_PAIRS }, (_, pair) => pair);
  if (phase === 'push') return pairs.map(() => JACK_STROKE.start + travelAt(s));
  if (phase === 'build') return pairs.map((pair) => buildStroke(pair, s));
  if (phase === 'climb') return pairs.map(() => JACK_STROKE.held);
  if (phase === 'lastMetres') {
    const share = smoothstep(s, LAST_RING_EASE[0], LAST_RING_EASE[1]);
    return pairs.map(() => lerp(JACK_STROKE.held, LAST_RING_STROKE, share));
  }
  if (phase === 'breakthrough')
    return pairs.map(() => LAST_RING_STROKE + BREAK_START_D - distanceAt(s));
  const retract = smoothstep(s, SHAFT_RETRACT[0], SHAFT_RETRACT[1]);
  return pairs.map(() => lerp(JACK_STROKE.end, JACK_STROKE.retracted, retract));
}

export function ringsBuiltAt(s: number): number {
  const phase = phaseAt(s);
  if (phase === 'push' || phase === 'build') return segmentsPlaced(s) === RING.segments ? 1 : 0;
  const travel = Math.min(travelAt(s), travelAt(PHASE_RANGES.intoShaft[0]));
  return 1 + Math.floor((travel - RING.width) / RING.width);
}
