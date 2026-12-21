import type { Group, Object3D } from 'three';
import type { Steps } from '@core/scene/pacing';
import type { AssemblyState, KneeReading, Pose, SegmentId, SkeletonTransforms } from '../../../ids';
import type { PartContext } from '../context';
import type { BodyLabelId, FixedLabelId } from '../types';

export type RobotRole = 'walker' | 'unfinished';

export interface FigureMount {
  readonly role: RobotRole;
  readonly group: Group;
  segment(id: SegmentId): Group;
}

export interface RobotView {
  readonly role: RobotRole;
  readonly pose: Pose;
  readonly skeleton: SkeletonTransforms;
  readonly knee: KneeReading;
  readonly shell: number;
}

export interface ModuleInstance {
  readonly labels: ReadonlyMap<BodyLabelId, Object3D>;
  readonly fixedLabels?: ReadonlyMap<FixedLabelId, Object3D>;
  setState(state: AssemblyState, robot: RobotView): void;
  update?(deltaSeconds: number, cameraDistance: number): boolean;
}

export interface RobotModule {
  mount(figure: FigureMount): ModuleInstance;
  dispose?(): void;
}

export type BuildRobotModule = (context: PartContext) => Steps<RobotModule>;

export function emptyInstance(): ModuleInstance {
  return { labels: new Map(), setState: () => undefined };
}

export function* emptyModule(): Steps<RobotModule> {
  yield;
  return { mount: emptyInstance };
}
