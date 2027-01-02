import { Group, Object3D, Vector3 } from 'three';
import type { PerspectiveCamera } from 'three';
import { LEFT_LABEL_PARTS } from '../ids';
import type { AssemblyState, PartId } from '../ids';
import { edgeAt } from './outline';

const ON_THE_LEFT: ReadonlySet<PartId> = new Set(LEFT_LABEL_PARTS);

export class LabelPins {
  readonly root = new Group();
  readonly pins: ReadonlyMap<PartId, Object3D>;
  private readonly anchors: ReadonlyMap<PartId, Object3D>;
  private readonly across = new Vector3();

  constructor(anchors: ReadonlyMap<PartId, Object3D>) {
    this.anchors = anchors;
    this.pins = new Map([...anchors.keys()].map((part) => [part, new Object3D()]));
    this.root.add(...this.pins.values());
  }

  follow(state: AssemblyState, camera: PerspectiveCamera): void {
    camera.updateMatrixWorld();
    this.across.setFromMatrixColumn(camera.matrixWorld, 0);
    this.pins.forEach((pin, part) => {
      const anchor = this.anchors.get(part);
      if (!anchor) return;
      const edge = edgeAt(part, state, anchor.position.y);
      pin.position
        .copy(anchor.position)
        .addScaledVector(this.across, ON_THE_LEFT.has(part) ? -edge : edge);
    });
  }
}
