import type { Box3, Object3D } from 'three';
import { CameraViews } from '@core/scene/cameraViews';
import { runPaced, yieldToMain } from '@core/scene/pacing';
import type { SceneShell } from '@core/scene/shell';
import { whenIdle } from '@core/scene/warmUp';
import { BED_REGIONS, CUP_REGIONS } from '../ids';
import type { AssemblyState, CameraView, RegionId } from '../ids';
import { COUNTER } from '../model/layout';
import { createAssembly } from './assembly';
import type { Assembly } from './assembly';
import { CAMERA_VIEWS } from './cameraViews';
import type { ViewRegion } from './cameraViews';

export type CoffeeControllerDependencies = Pick<
  SceneShell,
  'scene' | 'materials' | 'textures' | 'labels' | 'rig' | 'viewport' | 'invalidate'
>;

export type ViewFramer = Pick<CameraViews<CameraView, ViewRegion>, 'frame'>;

const BOUNDS_REGION: RegionId = 'counter';

export function resolveRegion(id: ViewRegion, state: Pick<AssemblyState, 'machine'>): RegionId {
  if (id === 'machine') return state.machine;
  if (id === 'bed') return BED_REGIONS[state.machine];
  if (id === 'cups') return CUP_REGIONS[state.machine];
  return id;
}

export class CoffeeController {
  readonly views: ViewFramer;
  private readonly dependencies: CoffeeControllerDependencies;
  private assembly: Assembly | null = null;
  private state: AssemblyState | null = null;
  private cancelWarmUp: () => void = () => {};
  private generation = 0;

  constructor(dependencies: CoffeeControllerDependencies) {
    this.dependencies = dependencies;
    this.views = new CameraViews<CameraView, ViewRegion>(dependencies.rig, {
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
    this.state = state;
    scene.add(assembly.root);
    labels.attach(assembly.labelAnchors());
    this.dependencies.rig.setBounds(assembly.region(BOUNDS_REGION), COUNTER.topY);
    this.cancelWarmUp = whenIdle(() => assembly.warmUp?.((object) => this.compileHidden(object)));
  }

  setState(state: AssemblyState): void {
    this.state = state;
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

  private regionBox(id: ViewRegion): Box3 | null {
    if (!this.assembly || !this.state) return null;
    return this.assembly.region(resolveRegion(id, this.state)).clone();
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
