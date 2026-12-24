import type { Group, Object3D } from 'three';
import type { Steps } from '@core/scene/pacing';
import type { AssemblyState, PartId } from '../../ids';
import type { PartContext } from './context';

export const DETAIL_IDS = ['inside', 'site'] as const;

export type DetailId = (typeof DETAIL_IDS)[number];

export interface Shot {
  readonly metresToTarget: number;
  readonly hidesRepair: boolean;
}

export interface DetailPart {
  readonly root: Group;
  readonly labels: ReadonlyMap<PartId, Object3D>;
  setState(state: AssemblyState): void;
  update(deltaSeconds: number, shot: Shot): boolean;
  dispose(): void;
}

export type DetailBuilder = (context: PartContext, state: AssemblyState) => Steps<DetailPart>;
