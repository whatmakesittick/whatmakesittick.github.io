import type { Box3, Object3D } from 'three';
import { CameraViews } from '@core/scene/cameraViews';
import { runPaced, yieldToMain } from '@core/scene/pacing';
import type { SceneShell } from '@core/scene/shell';
import { whenIdle } from '@core/scene/warmUp';
import type { AssemblyState, CameraView, RegionId } from '../ids';
import { FLOOR_Y } from '../model/layout';
import { createAssembly } from './assembly';
import type { Assembly } from './assembly';
import { CAMERA_VIEWS } from './cameraViews';

export type PipeOrganControllerDependencies = Pick<
  SceneShell,
  'scene' | 'materials' | 'textures' | 'labels' | 'rig' | 'viewport' | 'invalidate'
>;

export type ViewFramer = Pick<CameraViews<CameraView, RegionId>, 'frame'>;

const BOUNDS_REGION: RegionId = 'organ';

export class PipeOrganController {
  readonly views: ViewFramer;
  private readonly dependencies: PipeOrganControllerDependencies;
  private assembly: Assembly | null = null;
  private cancelWarmUp: () => void = () => {};
  private generation = 0;

  constructor(dependencies: PipeOrganControllerDependencies) {
    this.dependencies = dependencies;
    this.views = new CameraViews<CameraView, RegionId>(dependencies.rig, {
      views: CAMERA_VIEWS,
      region: (id) => this.regionBox(id),
    });
  }

  async build(state: AssemblyState): Promise<void> {
    const { scene, materials, textures, labels } = this.dependencies;
    this.dispose();
    const generation = this.generation;
    await yieldToMain();
    if (generation !== this.generation) return;
    const invalidate = () => this.dependencies.invalidate();
    const assembly = await runPaced(createAssembly({ materials, textures, invalidate }, state));
    if (generation !== this.generation) {
      assembly.dispose();
      return;
    }
    this.assembly = assembly;
    scene.add(assembly.root);
    labels.attach(assembly.labelAnchors());
    this.dependencies.rig.setBounds(assembly.region(BOUNDS_REGION), FLOOR_Y);
    this.cancelWarmUp = whenIdle(() => assembly.warmUp?.((object) => this.compileHidden(object)));
  }

  setState(state: AssemblyState): void {
    this.assembly?.setState(state);
  }

  update(deltaSeconds: number): boolean {
    return this.assembly?.update(deltaSeconds, this.dependencies.rig.camera.position) ?? false;
  }

  dispose(): void {
    this.generation += 1;
    this.cancelWarmUp();
    this.assembly?.root.removeFromParent();
    this.assembly?.dispose();
    this.assembly = null;
  }

  private regionBox(id: RegionId): Box3 | null {
    return this.assembly?.region(id).clone() ?? null;
  }

  private compileHidden(object: Object3D): Promise<unknown> {
    const { viewport, rig, scene } = this.dependencies;
    const shown = object.visible;
    object.visible = true;
    const compiled = viewport.renderer.compileAsync(object, rig.camera, scene);
    object.visible = shown;
    return compiled;
  }
}
