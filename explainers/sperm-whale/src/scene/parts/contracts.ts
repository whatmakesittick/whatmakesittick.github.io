import type { Group, Object3D, Vector3 } from 'three';
import type { BodyId, NoseStepId, PartId } from '../../ids';
import type { WaterLight } from './sea/waterLight';

export interface WhaleBodyPose {
  strokePhase: number;
  strokeAmplitude: number;
  arch: number;
  rest: number;
  jawOpen: number;
  turn: number;
  flipper: number;
}

export const NEUTRAL_BODY_POSE: WhaleBodyPose = {
  strokePhase: 0,
  strokeAmplitude: 0,
  arch: 0,
  rest: 0,
  jawOpen: 0,
  turn: 0,
  flipper: 0,
};

export interface WhaleBody {
  readonly root: Group;
  readonly lengthM: number;
  readonly rockPivotShare: number;
  setBodyPose(pose: WhaleBodyPose): void;
  setSkinView(view: BodyId): void;
  bodyPoint(restPoint: Vector3, target: Vector3): Vector3;
}

export interface SeaState {
  depthM: number;
  daylight: number;
  redLight: number;
}

export interface SeaScene {
  readonly root: Group;
  readonly light: WaterLight;
  setState(state: SeaState): void;
  advance(deltaSeconds: number, flow: Vector3): void;
  setFocus(point: Vector3): void;
}

export interface Anatomy {
  readonly group: Group;
  setView(view: BodyId): void;
  setSqueeze(lungShare: number, ribFold: number): void;
  setNoseStep(step: NoseStepId | null): void;
  setPlaying(playing: boolean): void;
  update(deltaSeconds: number): boolean;
  anchor(part: PartId): Object3D | null;
  dispose(): void;
}
