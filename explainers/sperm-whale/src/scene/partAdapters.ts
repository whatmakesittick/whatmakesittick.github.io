import { Group, Vector3 } from 'three';
import type { Camera, Mesh, Object3D } from 'three';
import type { Anatomy, SeaScene, SeaState } from './parts/contracts';
import type { PartContext } from './parts/context';
import { Sea } from './parts/sea/sea';
import { MOTHER } from './parts/whale/variants';
import type { WhaleVariant } from './parts/whale/whale';
import { BABYSITTER_LENGTH_M } from '../model/scale';
import type { WaterLight } from './parts/sea/waterLight';

export interface LitSea extends SeaScene {
  readonly light: WaterLight;
}

class SeaAdapter implements LitSea {
  readonly root: Group;
  readonly light: WaterLight;
  private readonly sea: Sea;
  private readonly flow = new Vector3();
  private state: SeaState = { depthM: 0, daylight: 1, redLight: 1 };
  private pendingSeconds = 0;

  constructor(context: PartContext) {
    this.sea = new Sea(context);
    this.root = this.sea.root;
    this.light = this.sea.light;
    const backdrop = this.root.children[0] as Mesh;
    const placeBackdrop = backdrop.onBeforeRender.bind(backdrop);
    backdrop.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
      placeBackdrop(renderer, scene, camera, geometry, material, group);
      this.render(camera);
    };
  }

  setState(state: SeaState): void {
    this.state = state;
  }

  advance(deltaSeconds: number, flow: Vector3): void {
    this.pendingSeconds += deltaSeconds;
    this.flow.copy(flow);
  }

  private render(camera: Camera): void {
    this.sea.setDepth(this.state.depthM, this.state.daylight, camera);
    this.sea.update(this.pendingSeconds, camera, this.flow);
    this.pendingSeconds = 0;
  }
}

export function createSea(context: PartContext): LitSea {
  return new SeaAdapter(context);
}

class NullAnatomy implements Anatomy {
  readonly group = new Group();

  setView(): void {}

  setSqueeze(): void {}

  setNoseStep(): void {}

  update(): boolean {
    return false;
  }

  anchor(): Object3D | null {
    return null;
  }

  dispose(): void {
    this.group.removeFromParent();
  }
}

export function createNullAnatomy(): Anatomy {
  return new NullAnatomy();
}

export const BABYSITTER: WhaleVariant = {
  ...MOTHER,
  id: 'babysitter',
  lengthM: BABYSITTER_LENGTH_M,
};
