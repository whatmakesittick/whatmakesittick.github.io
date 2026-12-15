import {
  Color,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  TorusGeometry,
  Vector3,
} from 'three';
import { clamp } from '@core/math';
import type { AssemblyState, FlightReading, Point } from '../../../ids';
import { SIDEWAYS_ARROW_GAIN, WEIGHT_ARROW_M, forcesAt, workingMean } from '../../../model/forces';
import { PROP_RADIUS_M } from '../../../model/constants';
import { totalMassKg } from '../../../model/hover';
import { MOTORS, PROP_Y } from '../../../model/layout';
import type { HoverboardColors } from '../../../theme';
import type { BuildContext } from '../context';
import { ARROW_STYLES, FORCES, RENDER_ORDER } from './constants';
import type { EffectsLook } from './constants';
import { ArrowBatch } from './arrows';
import { Overlay } from './overlay';
import type { BoardFrame } from './frame';
import { overlayMaterial } from './overlayMaterial';

export type ForceTone = 'weight' | 'thrust' | 'drag';

export interface ForcePlan {
  origin: Point;
  direction: Point;
  length: number;
  tone: ForceTone;
  style: keyof typeof ARROW_STYLES;
  dashed: boolean;
}

const RING_SIDES = 6;
const RING_SEGMENTS = 48;
const SINGLE_ARROWS = 4;
const THRUST_PLAN = 1;
const SHAFT_CAPACITY = MOTORS.length + SINGLE_ARROWS + 2 * FORCES.maxDashes;
const HEAD_CAPACITY = MOTORS.length + SINGLE_ARROWS;
const DOWN = new Vector3(0, -1, 0);
const AHEAD = new Vector3(1, 0, 0);
const NO_TURN = new Quaternion();
const UP: Point = [0, 1, 0];
const direction = new Vector3();
const origin = new Vector3();
const placed = new Matrix4();
const ringScale = new Vector3();

function inBoard(world: Vector3, inverse: Quaternion): Point {
  const local = direction.copy(world).applyQuaternion(inverse);
  return [local.x, local.y, local.z];
}

export function systemCentre(flight: FlightReading, riderKg: number): Point {
  const share = riderKg / totalMassKg(riderKg);
  const [x, z] = flight.riderShift;
  return [x * share, flight.comHeight, z * share];
}

function plan(
  origin: Point,
  direction: Point,
  length: number,
  tone: ForceTone,
  style: ForcePlan['style'] = 'main',
  dashed = false,
): ForcePlan {
  return { origin, direction, length, tone, style, dashed };
}

export function motorArrowScale(thrustN: number, meanN: number): number {
  return 1 + FORCES.motorGain * (thrustN / meanN - 1);
}

function motorPlans(flight: FlightReading): ForcePlan[] {
  const mean = workingMean(flight);
  return MOTORS.flatMap((motor, index) => {
    const thrust = flight.motorThrustsN[index];
    if (index === flight.stopped || thrust <= 0) return [];
    const scale = motorArrowScale(thrust, mean);
    return [
      plan([motor.x, FORCES.motorBaseY, motor.z], UP, FORCES.motorMeanM * scale, 'thrust', 'motor'),
    ];
  });
}

export function forcePlans(
  flight: FlightReading,
  riderKg: number,
  inverse: Quaternion,
): ForcePlan[] {
  const forces = forcesAt(flight, riderKg);
  const centre = systemCentre(flight, riderKg);
  const sideways = WEIGHT_ARROW_M * SIDEWAYS_ARROW_GAIN;
  const ahead = inBoard(AHEAD, inverse);
  const behind: Point = [-ahead[0], -ahead[1], -ahead[2]];
  const along = forces.sideways < 0 ? behind : ahead;
  return [
    plan(centre, inBoard(DOWN, inverse), WEIGHT_ARROW_M * forces.weight, 'weight'),
    plan([0, PROP_Y, 0], UP, WEIGHT_ARROW_M * forces.thrust, 'thrust'),
    plan(centre, along, sideways * Math.abs(forces.sideways), 'thrust', 'side', true),
    plan(centre, behind, sideways * forces.drag, 'drag', 'side', true),
    ...motorPlans(flight),
  ];
}

export function ringLoads(flight: FlightReading): number[] {
  const mean = workingMean(flight);
  const { base, gain, min } = FORCES.ringLoad;
  return flight.motorThrustsN.map((thrust, index) =>
    index === flight.stopped || mean <= 0 ? 0 : clamp(base + gain * (thrust / mean - 1), min, 1),
  );
}

export class ForceOverlay extends Overlay {
  private readonly arrows: ArrowBatch;
  private readonly rings: InstancedMesh;
  private readonly tones: Readonly<Record<ForceTone, Color>>;
  private readonly idle: Color;
  private readonly tone = new Color();

  constructor(context: BuildContext, look: EffectsLook, colours: HoverboardColors) {
    super();
    const arrowMaterial = overlayMaterial(context, 'forceArrows', {
      color: '#ffffff',
      emissive: '#ffffff',
    });
    const ringMaterial = context.tracker.track(
      new MeshBasicMaterial({ transparent: true, depthWrite: false }),
    );
    context.materials.register('forceArrows', ringMaterial);
    this.materials = [arrowMaterial, ringMaterial];
    this.arrows = new ArrowBatch(context, arrowMaterial, SHAFT_CAPACITY, HEAD_CAPACITY);
    const ring = context.tracker.track(
      new TorusGeometry(1, FORCES.ringTube, RING_SIDES, RING_SEGMENTS).rotateX(Math.PI / 2),
    );
    this.rings = new InstancedMesh(ring, ringMaterial, MOTORS.length);
    this.rings.renderOrder = RENDER_ORDER.rings;
    this.rings.frustumCulled = false;
    MOTORS.forEach((motor, index) => {
      ringScale.setScalar(PROP_RADIUS_M);
      this.rings.setMatrixAt(
        index,
        placed.compose(origin.set(motor.x, PROP_Y, motor.z), NO_TURN, ringScale),
      );
      this.rings.setColorAt(index, this.tone);
    });
    this.tones = {
      weight: new Color(colours.weight),
      thrust: new Color(colours.thrust),
      drag: new Color(colours.drag),
    };
    this.idle = new Color(look.ringIdle);
    this.object.add(this.arrows.shafts, this.arrows.heads, this.rings);
  }

  setState(state: AssemblyState, frame: BoardFrame): void {
    if (!this.shown(state.view.forces)) return;
    const { flight } = state;
    const plans = forcePlans(flight, state.riderKg, frame.inverse);
    this.arrows.begin();
    plans.forEach((plan) => {
      this.arrows.add({
        origin: origin.set(...plan.origin),
        direction: direction.set(...plan.direction).normalize(),
        length: plan.length,
        style: ARROW_STYLES[plan.style],
        tone: this.tones[plan.tone],
        dashed: plan.dashed,
      });
    });
    this.arrows.end();
    this.anchor.position.set(0, PROP_Y + plans[THRUST_PLAN].length, 0);
    ringLoads(flight).forEach((load, index) => {
      this.rings.setColorAt(index, this.tone.copy(this.idle).lerp(this.tones.thrust, load));
    });
    if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
  }
}
