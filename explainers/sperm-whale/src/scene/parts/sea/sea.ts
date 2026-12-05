import { Group, Vector3 } from 'three';
import type { Camera } from 'three';
import type { PartContext } from '../context';
import { SeaBackdrop } from './backdrop';
import { MarineSnow } from './marineSnow';
import { createMood, moodAt } from './mood';
import type { SeaMood } from './mood';
import { WaterLight } from './waterLight';

export class Sea {
  readonly root = new Group();
  readonly light = new WaterLight();
  readonly mood: SeaMood = createMood();
  private readonly backdrop: SeaBackdrop;
  private readonly snow: MarineSnow;
  private readonly still = new Vector3();

  constructor(context: PartContext) {
    this.backdrop = new SeaBackdrop(context, this.light);
    this.snow = new MarineSnow(context);
    this.root.add(this.backdrop.mesh, this.snow.object, this.snow.sparkObject);
  }

  setDepth(depthM: number, daylight: number, camera: Camera): void {
    moodAt(depthM, daylight, this.mood);
    this.light.apply(this.mood, camera.position.y);
  }

  update(seconds: number, camera: Camera, flow: Vector3 = this.still): void {
    this.light.advance(seconds);
    this.snow.update(seconds, flow, camera, this.mood);
  }
}
