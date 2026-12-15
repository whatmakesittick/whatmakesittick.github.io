import { Group, Object3D } from 'three';
import type { Material } from 'three';
import { Fade } from './fade';

export class Overlay {
  readonly object = new Group();
  readonly anchor = new Object3D();
  protected materials: Material[] = [];
  private readonly fade = new Fade();

  constructor() {
    this.object.add(this.anchor);
    this.object.visible = false;
  }

  update(deltaSeconds: number): boolean {
    const fading = this.fade.advance(deltaSeconds);
    if (fading) this.show();
    return fading;
  }

  protected shown(wanted: boolean): boolean {
    this.fade.aim(wanted);
    this.show();
    return this.fade.visible;
  }

  private show(): void {
    this.materials.forEach((material) => (material.opacity = this.fade.value));
    this.object.visible = this.fade.value > 0;
  }
}
