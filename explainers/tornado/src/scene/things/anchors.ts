import { Group, Object3D } from 'three';
import { PART_IDS } from '../../ids';
import type { AssemblyState, PartId } from '../../ids';
import { isPresent, markPlace } from '../../model';
import type { Thing, ThingContext } from './thing';

export class Anchors implements Thing {
  readonly root = new Group();
  readonly places: ReadonlyMap<PartId, Object3D> = new Map(
    PART_IDS.map((part) => [part, new Object3D()]),
  );
  private readonly landAt: ThingContext['landAt'];

  constructor({ landAt }: Pick<ThingContext, 'landAt'>) {
    this.landAt = landAt;
    this.root.name = 'anchors';
    this.root.add(...this.places.values());
  }

  take(state: AssemblyState): void {
    this.places.forEach((place, part) => {
      place.position.set(...markPlace(part, state, this.landAt));
      place.visible = isPresent(part, state);
    });
  }

  update(): boolean {
    return false;
  }

  dispose(): void {}
}
