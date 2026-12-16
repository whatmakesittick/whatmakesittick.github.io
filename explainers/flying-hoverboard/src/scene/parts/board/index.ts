import { Group } from 'three';
import type { Color, Object3D } from 'three';
import { anchorAt } from '@core/scene/parts';
import type { Steps } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import type { AssemblyState, PartId } from '../../../ids';
import {
  BOARD,
  LEG_POSITIONS,
  MOTORS,
  PROP_RADIUS_M,
  PROP_Y,
  RIDER,
  STOPPED_MOTOR,
} from '../../../model';
import { boardFinishes } from '../../finishes';
import type { BuildContext } from '../context';
import { BATTERY_FACE_Z, BATTERY_TOP, buildBattery } from './battery';
import { bindingPoint, buildBindings } from './bindings';
import { buildControllers, controllerTop } from './controllers';
import { buildDeck, HALO_LEVEL } from './deck';
import type { DeckLights } from './deck';
import { ARM_LINES, buildFrame } from './frame';
import { BoardKit } from './kit';
import { Propellers } from './propellers';
import { weaveNormalMap } from './weave';

export const BOARD_PART_IDS = [
  'deck',
  'lightRim',
  'bindings',
  'battery',
  'cornerMotors',
  'sideMotors',
  'centreMotors',
  'propellers',
  'controllers',
  'legs',
  'stoppedMotor',
] as const satisfies readonly PartId[];

export type BoardPartId = (typeof BOARD_PART_IDS)[number];

export interface Board {
  root: Group;
  riderMount: Group;
  anchors: Readonly<Record<BoardPartId, Object3D>>;
  setState(state: AssemblyState): void;
  update(deltaSeconds: number, cameraDistance: number): boolean;
  dispose(): void;
}

const BREATH = { periodS: 3.6, depth: 0.16 };
const LABEL_MOTORS = { cornerMotors: 3, sideMotors: 4, centreMotors: 8, controllers: 4 };
const LABEL_X = { deck: -0.3, lightRim: 0.7 };
const CAN_MIDDLE = (BOARD.motor.canTop + BOARD.motor.canBottom) / 2;
const LEG_LABEL = { index: 3, y: 0.25 };
const HALF_WIDTH = BOARD.deck.width / 2;
const STRIP_Y = BOARD.deck.top - BOARD.lightRim.belowTop - BOARD.lightRim.height / 2;
const DISC_LABEL_SHARE = 0.85;

function canAnchor(root: Object3D, index: number): Object3D {
  const motor = MOTORS[index];
  return anchorAt(root, motor.x, CAN_MIDDLE, motor.z);
}

function placeAnchors(roots: Readonly<Record<BoardPartId, Group>>): Record<BoardPartId, Object3D> {
  const stopped = MOTORS[STOPPED_MOTOR];
  const side = MOTORS[LABEL_MOTORS.sideMotors];
  const [legX, legZ] = LEG_POSITIONS[LEG_LABEL.index];
  return {
    deck: anchorAt(roots.deck, LABEL_X.deck, BOARD.deck.top, BOARD.deck.rim / 2 - HALF_WIDTH),
    lightRim: anchorAt(roots.lightRim, LABEL_X.lightRim, STRIP_Y, HALF_WIDTH + 0.004),
    bindings: anchorAt(roots.bindings, ...bindingPoint(0, [0.08, RIDER.soleY + 0.06, -0.03])),
    battery: anchorAt(roots.battery, 0, BATTERY_TOP - 0.05, BATTERY_FACE_Z),
    cornerMotors: canAnchor(roots.cornerMotors, LABEL_MOTORS.cornerMotors),
    sideMotors: canAnchor(roots.sideMotors, LABEL_MOTORS.sideMotors),
    centreMotors: canAnchor(roots.centreMotors, LABEL_MOTORS.centreMotors),
    propellers: anchorAt(
      roots.propellers,
      side.x,
      PROP_Y,
      side.z + PROP_RADIUS_M * DISC_LABEL_SHARE,
    ),
    controllers: anchorAt(roots.controllers, ...controllerTop(ARM_LINES[LABEL_MOTORS.controllers])),
    legs: anchorAt(roots.legs, legX, LEG_LABEL.y, legZ),
    stoppedMotor: anchorAt(roots.stoppedMotor, stopped.x, PROP_Y, stopped.z),
  };
}

class Breath {
  private time = 0;
  private readonly lights: DeckLights;
  private readonly base: Color;

  constructor(lights: DeckLights) {
    this.lights = lights;
    this.base = lights.strip.emissive.clone();
  }

  advance(deltaSeconds: number): void {
    this.time = (this.time + deltaSeconds) % BREATH.periodS;
    this.apply(1 + BREATH.depth * Math.sin((2 * Math.PI * this.time) / BREATH.periodS));
  }

  rest(): void {
    this.time = 0;
    this.apply(1);
  }

  private apply(level: number): void {
    this.lights.strip.emissive.copy(this.base).multiplyScalar(level);
    this.lights.halo.uniforms.strength.value = HALO_LEVEL * level;
  }
}

export function* buildBoard(context: BuildContext): Steps<Board> {
  const root = new Group();
  const riderMount = new Group();
  root.add(riderMount);
  const tracker = new ResourceTracker();
  const finishes = boardFinishes(context.environment, tracker.track(weaveNormalMap()));
  const kit = new BoardKit(finishes, context.materials, tracker, BOARD_PART_IDS, root);
  const breath = new Breath(buildDeck(kit));
  kit.flush();
  yield;
  buildFrame(kit);
  kit.flush();
  yield;
  buildControllers(kit);
  buildBindings(kit);
  kit.flush();
  yield;
  buildBattery(kit);
  kit.flush();
  yield;
  const propellers = new Propellers(kit);
  const anchors = placeAnchors(kit.roots);
  let breathing = false;
  return {
    root,
    riderMount,
    anchors,
    setState: (state) => propellers.setState(state),
    update(deltaSeconds, cameraDistance) {
      const turning = propellers.update(deltaSeconds, cameraDistance);
      if (turning) breath.advance(deltaSeconds);
      else if (breathing) breath.rest();
      breathing = turning;
      return turning;
    },
    dispose() {
      tracker.dispose();
      root.removeFromParent();
    },
  };
}
