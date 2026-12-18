import { Group, Object3D } from 'three';
import type { Vector3 } from 'three';
import { toRadians } from '@core/math';
import type { FlightReading, PartId, PodKind, Point, Side, StationId, ViewOptions } from '../ids';
import {
  BATTERY_PACKS,
  GROUND_Y,
  INBOARD_JOINT,
  INBOARD_NACELLE,
  MOTOR_UNIT,
  TAIL_POD,
  TIP_POD,
  V_TAIL,
  WHEEL_RADIUS_M,
  WING,
  wingChordY,
} from '../model/layout';
import type { PodSpec } from '../model/layout';
import { DRIVE_ARM, DRIVE_ARM_SIDE_OFFSET_M, linkagePose } from '../model/linkage';
import type { LinkagePose } from '../model/linkage';
import { PROPELLER_RADIUS_M } from '../model/scale';

export type AircraftLabelId = Exclude<PartId, 'liftArrows' | 'airflow' | 'vertiport'>;

interface Placement {
  side: Side;
  flight: FlightReading;
}

type Place = (out: Vector3, placement: Placement) => void;
type Shown = (flight: FlightReading, view: ViewOptions) => boolean;

const SKIN_GAP_M = 0.03;
const SIDE_SWITCH_M = 0.5;
const POSE_STEPS_PER_DEGREE = 2;
const RIGHT: Side = 1;
const LEFT: Side = -1;
const STATIONS_BY_SIDE: Readonly<Record<PodKind, Readonly<Record<Side, StationId>>>> = {
  tip: { [LEFT]: 1, [RIGHT]: 4 },
  inboard: { [LEFT]: 2, [RIGHT]: 3 },
  tail: { [LEFT]: 5, [RIGHT]: 6 },
};
const STOPPED_INBOARD = STATIONS_BY_SIDE.inboard[LEFT];
const STOPPED_TAIL = STATIONS_BY_SIDE.tail[RIGHT];

const CABIN_SIDE: Point = [1.0, 0.25, 0.69];
const PILOT_SEAT: Point = [1.55, 0.35, -0.28];
const PASSENGER_SEATS: Point = [0.7, 0.35, 0.3];
const WING_LABEL_Z = 3.6;
const TAIL_LABEL_Z = 1.3;
const GEAR_WHEEL: Point = [-0.55, GROUND_Y + WHEEL_RADIUS_M, 1.12];
const NACELLE_LABEL_X = 1.6;
const TIP_POD_BODY_M = 0.6;
const TAIL_POD_BODY_M = -0.3;
const DISC_RIM_SHARE = 0.75;
const DOWNWASH_BELOW_M = 3;
const DOWNWASH_OUT_SHARE = 0.5;
const NOSE_AHEAD_M = 0.3;
const MOTOR_BEHIND_HUB_SHARE = 0.5;
const ARM_SHARE = 0.5;
const INNER_PACK_FROM_END = 2;
const ABOVE_GROUND_M = 0.4;

const poses = new Map<number, LinkagePose>();

function poseAt(tiltDeg: number): LinkagePose {
  const key = Math.round(tiltDeg * POSE_STEPS_PER_DEGREE);
  let pose = poses.get(key);
  if (!pose) {
    pose = linkagePose(key / POSE_STEPS_PER_DEGREE);
    poses.set(key, pose);
  }
  return pose;
}

function tiltOf(flight: FlightReading, station: StationId): number {
  return flight.podTilt[station - 1] ?? 0;
}

function tiltOn(flight: FlightReading, kind: PodKind, side: Side): number {
  return tiltOf(flight, STATIONS_BY_SIDE[kind][side]);
}

function fixed([x, y, z]: Point): Place {
  return (out, { side }) => out.set(x, y, side * z);
}

function farSide([x, y, z]: Point): Place {
  return (out, { side }) => out.set(x, y, -side * z);
}

function onLeft([x, y, z]: Point): Place {
  return (out) => out.set(x, y, z);
}

function alongPod(kind: PodKind, along: number, outward: number): Place {
  const spec = kind === 'tip' ? TIP_POD : TAIL_POD;
  return (out, { side, flight }) => {
    const angle = toRadians(tiltOn(flight, kind, side));
    const [x, y, z] = spec.hinge;
    out.set(x + Math.cos(angle) * along, y + Math.sin(angle) * along, side * (z + outward));
  };
}

function podHub(out: Vector3, spec: PodSpec, side: Side, tiltDeg: number, ahead: number): void {
  const angle = toRadians(tiltDeg);
  const reach = spec.arm + ahead;
  const [x, y, z] = spec.hinge;
  out.set(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach, side * z);
}

function inboardHub(out: Vector3, side: Side, tiltDeg: number, ahead: number): void {
  const { hub, axis } = poseAt(tiltDeg);
  const [x, y, z] = INBOARD_JOINT;
  out.set(x + hub[0] + axis[0] * ahead, y + hub[1] + axis[1] * ahead, side * z);
}

const tipDiscRim: Place = (out, { side, flight }) => {
  podHub(out, TIP_POD, side, tiltOn(flight, 'tip', side), 0);
  out.z += side * PROPELLER_RADIUS_M * DISC_RIM_SHARE;
};

const inboardDiscRim: Place = (out, { side, flight }) => {
  inboardHub(out, side, tiltOn(flight, 'inboard', side), 0);
  out.z += side * PROPELLER_RADIUS_M * DISC_RIM_SHARE;
};

const downwash: Place = (out, { side, flight }) => {
  const tilt = tiltOn(flight, 'tip', side);
  const angle = toRadians(tilt);
  podHub(out, TIP_POD, side, tilt, 0);
  out.x -= Math.cos(angle) * DOWNWASH_BELOW_M;
  out.y = Math.max(out.y - Math.sin(angle) * DOWNWASH_BELOW_M, groundBelow(flight));
  out.z += side * PROPELLER_RADIUS_M * DOWNWASH_OUT_SHARE;
};

function groundBelow(flight: FlightReading): number {
  return GROUND_Y - flight.height + ABOVE_GROUND_M;
}

const motor: Place = (out, { side, flight }) => {
  const ahead = -MOTOR_UNIT.behindHub * MOTOR_BEHIND_HUB_SHARE;
  inboardHub(out, side, tiltOn(flight, 'inboard', side), ahead);
  out.z += side * (MOTOR_UNIT.radius + SKIN_GAP_M);
};

const linkage: Place = (out, { side, flight }) => {
  const { pins } = poseAt(tiltOn(flight, 'inboard', side));
  const [x, y, z] = INBOARD_JOINT;
  out.set(
    x + DRIVE_ARM.ground[0] + (pins[0][0] - DRIVE_ARM.ground[0]) * ARM_SHARE,
    y + DRIVE_ARM.ground[1] + (pins[0][1] - DRIVE_ARM.ground[1]) * ARM_SHARE,
    side * (z + DRIVE_ARM_SIDE_OFFSET_M + SKIN_GAP_M),
  );
};

const stoppedInboard: Place = (out, { flight }) =>
  inboardHub(out, LEFT, tiltOf(flight, STOPPED_INBOARD), NOSE_AHEAD_M);

const stoppedTail: Place = (out, { flight }) =>
  podHub(out, TAIL_POD, RIGHT, tiltOf(flight, STOPPED_TAIL), NOSE_AHEAD_M);

function wingTop(z: number): Point {
  const share = z / WING.tipZ;
  const leadingEdge = WING.rootLeadingEdge + (WING.tipLeadingEdge - WING.rootLeadingEdge) * share;
  return [(leadingEdge + WING.trailingEdge) / 2, wingChordY(z) + WING.rootThickness / 2, z];
}

function tailMiddle(z: number): Point {
  const share = (z - V_TAIL.rootZ) / (V_TAIL.tipZ - V_TAIL.rootZ);
  const leadingEdge =
    V_TAIL.rootLeadingEdge + (V_TAIL.tipLeadingEdge - V_TAIL.rootLeadingEdge) * share;
  const trailingEdge =
    V_TAIL.rootTrailingEdge + (V_TAIL.tipTrailingEdge - V_TAIL.rootTrailingEdge) * share;
  const rise = (z - V_TAIL.rootZ) * Math.tan(toRadians(V_TAIL.dihedralDeg));
  return [(leadingEdge + trailingEdge) / 2, V_TAIL.rootY + rise, z];
}

function packMiddle(): Point {
  const { from, to } = BATTERY_PACKS[BATTERY_PACKS.length - INNER_PACK_FROM_END];
  return [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, Math.abs(from[2] + to[2]) / 2];
}

const NACELLE_NOSE_SIDE: Point = [
  NACELLE_LABEL_X,
  INBOARD_NACELLE.axisY,
  INBOARD_NACELLE.z + INBOARD_NACELLE.noseRadius + SKIN_GAP_M,
];

export const PLACES: Readonly<Record<AircraftLabelId, Place>> = {
  cabin: fixed(CABIN_SIDE),
  pilotSeat: onLeft(PILOT_SEAT),
  seats: fixed(PASSENGER_SEATS),
  wing: fixed(wingTop(WING_LABEL_Z)),
  vTail: farSide(tailMiddle(TAIL_LABEL_Z)),
  wingtipPod: alongPod('tip', TIP_POD_BODY_M, TIP_POD.radius + SKIN_GAP_M),
  tiltHinge: alongPod('tip', 0, TIP_POD.radius + SKIN_GAP_M),
  inboardPod: fixed(NACELLE_NOSE_SIDE),
  tailPod: alongPod('tail', TAIL_POD_BODY_M, TAIL_POD.radius + SKIN_GAP_M),
  linkage,
  propeller: inboardDiscRim,
  blades: tipDiscRim,
  stoppedInboard,
  stoppedTail,
  motor,
  battery: fixed(packMiddle()),
  gear: fixed(GEAR_WHEEL),
  downwash,
};

function stoppedAt(station: StationId): Shown {
  return (flight) => flight.stopped[station - 1] === true;
}

const inside: Shown = (_, view) => view.cutaway;

const SHOWN: Readonly<Partial<Record<AircraftLabelId, Shown>>> = {
  cabin: (_, view) => !view.cutaway,
  pilotSeat: inside,
  seats: inside,
  battery: inside,
  downwash: (_, view) => view.airflow,
  stoppedInboard: stoppedAt(STOPPED_INBOARD),
  stoppedTail: stoppedAt(STOPPED_TAIL),
};

export function nearSide(cameraZ: number, aircraftZ: number, current: Side): Side {
  const offset = cameraZ - aircraftZ;
  if (offset > SIDE_SWITCH_M) return RIGHT;
  if (offset < -SIDE_SWITCH_M) return LEFT;
  return current;
}

export class AircraftLabelAnchors {
  readonly group = new Group();
  readonly labels: ReadonlyMap<PartId, Object3D>;
  private readonly anchors: readonly (readonly [AircraftLabelId, Object3D])[];
  private readonly placement: Placement;

  constructor(flight: FlightReading) {
    this.placement = { side: RIGHT, flight };
    this.group.name = 'labelAnchors';
    this.anchors = (Object.keys(PLACES) as AircraftLabelId[]).map((id) => {
      const anchor = new Object3D();
      anchor.name = id;
      this.group.add(anchor);
      return [id, anchor] as const;
    });
    this.labels = new Map<PartId, Object3D>(this.anchors);
  }

  place(flight: FlightReading, view: ViewOptions, cameraZ: number, aircraftZ: number): void {
    const { placement } = this;
    placement.side = nearSide(cameraZ, aircraftZ, placement.side);
    placement.flight = flight;
    for (let index = 0; index < this.anchors.length; index++) {
      const [id, anchor] = this.anchors[index];
      anchor.visible = SHOWN[id]?.(flight, view) ?? true;
      PLACES[id](anchor.position, placement);
    }
    this.group.updateMatrixWorld(true);
  }
}
