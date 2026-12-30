import type { Object3D } from 'three';
import { whenIdle } from '@core/scene/warmUp';

interface Waiting {
  readonly object: Object3D;
  readonly parent: Object3D;
}

const SLICE_MS = 10;

function hiddenBelow(parent: Object3D): readonly Waiting[] {
  return parent.children.flatMap((object) =>
    object.visible ? hiddenBelow(object) : [{ object, parent }],
  );
}

export class Backstage {
  private waiting: readonly Waiting[];
  private cancel = () => {};

  constructor(root: Object3D) {
    this.waiting = hiddenBelow(root);
    this.waiting.forEach(({ object }) => object.removeFromParent());
  }

  enterShown(): void {
    if (!this.waiting.some(({ object }) => object.visible)) return;
    this.waiting = this.waiting.filter((one) => {
      if (one.object.visible) one.parent.add(one.object);
      return !one.object.visible;
    });
  }

  enterWhenIdle(prepare: (object: Object3D) => void): void {
    const start = performance.now();
    while (this.waiting.length > 0 && performance.now() - start < SLICE_MS) {
      const [{ object, parent }, ...later] = this.waiting;
      this.waiting = later;
      parent.add(object);
      prepare(object);
    }
    if (this.waiting.length === 0) return;
    this.cancel = whenIdle(() => this.enterWhenIdle(prepare));
  }

  close(): void {
    this.cancel();
    this.waiting = [];
  }
}
