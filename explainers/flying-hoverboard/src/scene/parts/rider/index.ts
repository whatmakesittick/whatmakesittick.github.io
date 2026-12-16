import type { Group, Object3D } from 'three';
import type { RiderStance } from '../../../ids';
import type { AssemblyResources } from '../../assembly';

export interface Rider {
  root: Group;
  setStance(stance: RiderStance): void;
  headAnchor: Object3D;
  dispose(): void;
}

export async function createRider(resources: AssemblyResources): Promise<Rider> {
  const { buildRider } = await import('./buildRider');
  return buildRider(resources);
}
