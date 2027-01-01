import type { IUniform, Object3D } from 'three';
import type { AssemblyState, LandAt } from '../../ids';
import type { Quality } from '../parts/clouds';

export interface Thing {
  readonly root: Object3D;
  take(state: AssemblyState): void;
  update(stormSeconds: number, tornadoSeconds: number): boolean;
  dispose(): void;
}

export interface ThingContext {
  readonly shared: Record<string, IUniform>;
  readonly quality: Quality;
  readonly landAt: LandAt;
  readonly stillness: boolean;
}
