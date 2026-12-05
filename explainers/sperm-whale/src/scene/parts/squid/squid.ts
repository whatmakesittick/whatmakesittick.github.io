import { Group, Mesh } from 'three';
import type { PartContext } from '../context';
import { registered } from '../context';
import type { WaterLight } from '../sea/waterLight';
import { buildSquidGeometry } from './squidGeometry';
import { SquidMaterial } from './squidMaterial';

export class Squid {
  readonly root = new Group();
  private readonly material: SquidMaterial;

  constructor(context: PartContext, light: WaterLight) {
    this.material = registered(context, 'squid', new SquidMaterial(light.uniforms));
    const mesh = new Mesh(context.tracker.track(buildSquidGeometry()), this.material);
    mesh.name = 'squid';
    this.root.add(mesh);
  }

  setTime(seconds: number): void {
    this.material.setTime(seconds);
  }

  setLook(presence: number, flash: number): void {
    this.material.setLook(presence, flash);
  }
}
