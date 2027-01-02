import type { Box3, Object3D } from 'three';
import { CameraViews } from '@core/scene/cameraViews';
import { NO_SAFE_AREA } from '@core/scene/lens';
import type { ViewportSize } from '@core/scene/lens';
import { runPaced, yieldToMain } from '@core/scene/pacing';
import type { SceneShell } from '@core/scene/shell';
import { whenIdle } from '@core/scene/warmUp';
import type { AreaShape, AssemblyState, CameraView, RegionId } from '../ids';
import { SLAB } from '../model/layout';
import { prefersReducedMotion } from '@core/reducedMotion';
import { createAssembly } from './assembly';
import type { Assembly } from './assembly';
import { areaShape, cameraViews } from './cameraViews';
import { isSmall } from './presentLabels';

export type ElNinoControllerDependencies = Pick<
  SceneShell,
  'scene' | 'materials' | 'textures' | 'labels' | 'rig' | 'viewport'
>;

export interface ViewFramer {
  frame(view: CameraView, animate: boolean): void;
}

export class ElNinoController {
  readonly views: ViewFramer = { frame: (_view, animate) => this.present(animate) };
  private readonly dependencies: ElNinoControllerDependencies;
  private readonly still = prefersReducedMotion();
  private readonly cameraViews: CameraViews<CameraView, RegionId>;
  private readonly removers: readonly (() => void)[];
  private assembly: Assembly | null = null;
  private wanted: CameraView = 'tank';
  private shape: AreaShape;
  private size: ViewportSize = { width: 1, height: 1, safe: NO_SAFE_AREA };
  private framed = false;
  private drawn = false;
  private movedByReader = false;
  private cancelWarmUp: () => void = () => {};
  private generation = 0;

  constructor(dependencies: ElNinoControllerDependencies) {
    const { rig, viewport } = dependencies;
    this.dependencies = dependencies;
    this.shape = areaShape(rig.framing());
    const region = (id: RegionId, shape: AreaShape) => this.region(id, shape);
    this.cameraViews = new CameraViews<CameraView, RegionId>(rig, {
      views: cameraViews(region),
      region: (id) => region(id, this.shape),
    });
    this.removers = [
      viewport.onResize((size) => this.fitAgain(size)),
      () => rig.controls.removeEventListener('start', this.leaveToReader),
    ];
    rig.controls.addEventListener('start', this.leaveToReader);
  }

  async build(state: AssemblyState): Promise<void> {
    const { scene, materials, textures, labels, rig, viewport } = this.dependencies;
    this.clear();
    const generation = this.generation;
    await yieldToMain();
    if (generation !== this.generation) return;
    const resources = {
      materials,
      textures,
      software: viewport.quality.software,
      stillness: this.still,
    };
    const assembly = await runPaced(createAssembly(resources, state));
    if (generation !== this.generation) {
      assembly.dispose();
      return;
    }
    this.assembly = assembly;
    scene.add(assembly.root);
    rig.setBounds(assembly.region('tank', 'wide'), SLAB.floor);
    labels.attach(assembly.labelAnchors());
    this.cancelWarmUp = whenIdle(() => assembly.warmUp((object) => this.compileHidden(object)));
  }

  setState(state: AssemblyState, view: CameraView): void {
    this.assembly?.setState(state);
    if (view === this.wanted) return;
    this.wanted = view;
    if (this.framed) this.present(true);
  }

  update(deltaSeconds: number): boolean {
    if (!this.assembly) return false;
    this.drawn = true;
    const { camera, controls } = this.dependencies.rig;
    return this.assembly.update(deltaSeconds, camera.position.distanceTo(controls.target));
  }

  get small(): boolean {
    return isSmall(this.size);
  }

  dispose(): void {
    this.removers.forEach((remove) => remove());
    this.clear();
  }

  private clear(): void {
    this.generation += 1;
    this.cancelWarmUp();
    this.assembly?.root.removeFromParent();
    this.assembly?.dispose();
    this.assembly = null;
    this.framed = false;
  }

  private region(id: RegionId, shape: AreaShape): Box3 | null {
    return this.assembly?.region(id, shape) ?? null;
  }

  private present(animate: boolean): void {
    if (!this.assembly) return;
    this.cameraViews.frame(this.wanted, animate && !this.still);
    this.framed = true;
    this.movedByReader = false;
  }

  private fitAgain(size: ViewportSize): void {
    this.size = size;
    const shape = areaShape(this.dependencies.rig.framing());
    const reshaped = shape !== this.shape;
    this.shape = shape;
    if (!this.framed || (this.movedByReader && !reshaped)) return;
    this.present(this.drawn && !reshaped);
  }

  private readonly leaveToReader = (): void => {
    this.movedByReader = true;
  };

  private compileHidden(object: Object3D): void {
    const { viewport, rig, scene } = this.dependencies;
    const shown = object.visible;
    object.visible = true;
    void viewport.renderer.compileAsync(object, rig.camera, scene);
    object.visible = shown;
  }
}
