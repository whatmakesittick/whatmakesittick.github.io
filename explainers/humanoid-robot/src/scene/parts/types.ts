import type { Group, Object3D } from 'three';
import type { Steps } from '@core/scene/pacing';
import type { AssemblyState, PartId, SegmentId } from '../../ids';
import type { PartContext } from './context';

export const BODY_LABEL_IDS = [
  'head',
  'neck',
  'chest',
  'battery',
  'computer',
  'shoulderActuator',
  'elbowActuator',
  'forearmActuators',
  'wristActuator',
  'cables',
  'hand',
  'fingertips',
  'hipActuator',
  'kneeMotor',
  'rollerScrew',
  'actuatorRod',
  'kneeLinkage',
  'ankleActuators',
  'foot',
  'toe',
] as const satisfies readonly PartId[];

export type BodyLabelId = (typeof BODY_LABEL_IDS)[number];

export type FixedLabelId = Exclude<PartId, BodyLabelId>;

export interface ScenePart {
  readonly group: Group;
  readonly labels: ReadonlyMap<FixedLabelId, Object3D>;
  setState(state: AssemblyState): void;
  update(deltaSeconds: number, cameraDistance: number): boolean;
  dispose(): void;
}

export interface RobotFigure {
  readonly group: Group;
  readonly segments: ReadonlyMap<SegmentId, Object3D>;
  readonly bodyLabels: ReadonlyMap<BodyLabelId, Object3D>;
}

export interface RobotsPart extends ScenePart {
  readonly walker: RobotFigure;
  readonly unfinished: RobotFigure;
}

export interface WorldPart extends ScenePart {
  floorAt(x: number, z: number): number;
}

export type SparePart = ScenePart;

export type EffectsPart = ScenePart;

export type BuildWorld = (context: PartContext) => Steps<WorldPart>;
export type BuildRobots = (context: PartContext) => Steps<RobotsPart>;
export type BuildSpare = (context: PartContext) => Steps<SparePart>;
export type BuildEffects = (context: PartContext) => Steps<EffectsPart>;

export interface PartBuilders {
  readonly world: BuildWorld;
  readonly robots: BuildRobots;
  readonly spare: BuildSpare;
  readonly effects: BuildEffects;
}
