import { Fog, Group, Vector3 } from 'three';
import type { Camera, Scene } from 'three';
import type { SeaScene, SeaState } from '../contracts';
import type { PartContext } from '../context';
import { SeaBackdrop } from './backdrop';
import { MarineSnow } from './marineSnow';
import { createMood, moodAt } from './mood';
import type { SeaMood } from './mood';
import { SeaSurface } from './surface';
import { WaterLight, aboveShare } from './waterLight';

const FOG_NEAR_SHARE = 0.05;
const AIR_FOG = { near: 400, far: 3000 } as const;

export class Sea implements SeaScene {
  readonly root = new Group();
  readonly light = new WaterLight();
  readonly mood: SeaMood = createMood();
  private readonly snow: MarineSnow;
  private readonly surface: SeaSurface;
  private readonly forward = new Vector3();
  private state: SeaState = { depthM: 0, daylight: 1, redLight: 1 };

  constructor(context: PartContext) {
    const backdrop = new SeaBackdrop(context, this.light, (camera, scene) =>
      this.follow(camera, scene),
    );
    this.surface = new SeaSurface(context, this.light);
    this.snow = new MarineSnow(context, this.light);
    this.root.add(backdrop.mesh, this.surface.mesh, ...this.snow.objects);
    this.setState(this.state);
  }

  setState(state: SeaState): void {
    this.state = { ...state };
    moodAt(state.depthM, this.mood);
    this.light.apply(this.mood, this.state);
  }

  advance(deltaSeconds: number, flow: Vector3): void {
    this.light.advance(deltaSeconds);
    this.snow.update(deltaSeconds, flow, this.mood);
  }

  setFocus(point: Vector3): void {
    this.snow.setFocus(point);
  }

  private follow(camera: Camera, scene: Scene): void {
    this.light.follow(camera);
    this.surface.follow(camera);
    camera.getWorldDirection(this.forward);
    this.snow.aimFocus(camera.position, this.forward);
    const above = aboveShare(this.light.heightAboveSea(camera));
    this.snow.objects.forEach((points) => {
      points.visible = above < 1;
    });
    if (scene.fog instanceof Fog) this.tintFog(scene.fog, above);
  }

  private tintFog(fog: Fog, above: number): void {
    const visibility = 1 / Math.max(this.mood.extinctionPerM, 1e-4);
    fog.color.copy(this.mood.side).lerp(this.light.uniforms.uSkyHaze.value, above);
    fog.near = visibility * FOG_NEAR_SHARE + (AIR_FOG.near - visibility * FOG_NEAR_SHARE) * above;
    fog.far = visibility + (AIR_FOG.far - visibility) * above;
  }
}
