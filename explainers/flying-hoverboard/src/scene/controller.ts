import { Vector3 } from 'three';
import type { Object3D } from 'three';
import { CameraViews } from '@core/scene/cameraViews';
import { runPaced } from '@core/scene/pacing';
import { regionFromSpec } from '@core/scene/regions';
import type { SceneShell } from '@core/scene/shell';
import { whenIdle } from '@core/scene/warmUp';
import type { AnchorId, AssemblyState, CameraView, Point } from '../ids';
import { GORGE_BOUNDS, WATER_Y, cameraFloor } from '../model';
import { createAssembly } from './assembly';
import type { Assembly } from './assembly';
import { FOLLOW_VIEWS, cameraViews } from './cameraViews';

export type HoverboardControllerDependencies = Pick<
  SceneShell,
  'scene' | 'materials' | 'textures' | 'labels' | 'rig' | 'viewport' | 'invalidate'
>;

export type ViewFramer = Pick<CameraViews<CameraView>, 'frame'>;

export function liftAboveFloor(position: Vector3): boolean {
  const floor = cameraFloor(position.x, position.z);
  if (position.y >= floor) return false;
  position.y = floor;
  return true;
}

export class HoverboardController {
  readonly views: ViewFramer;
  private readonly dependencies: HoverboardControllerDependencies;
  private readonly cameraViews: CameraViews<CameraView>;
  private assembly: Assembly | null = null;
  private followed: AnchorId = 'board';
  private cancelWarmUp: () => void = () => {};
  private readonly removeGuard: () => void;
  private generation = 0;

  constructor(dependencies: HoverboardControllerDependencies) {
    this.dependencies = dependencies;
    this.cameraViews = new CameraViews<CameraView>(dependencies.rig, {
      views: cameraViews((id) => this.anchorPoint(id)),
      region: () => null,
      anchor: () => this.assembly?.anchor(this.followed) ?? null,
    });
    this.views = {
      frame: (view, animate, variant) => {
        this.followed = FOLLOW_VIEWS[view].anchor;
        this.cameraViews.frame(view, animate, variant);
      },
    };
    this.removeGuard = dependencies.rig.onChange(() => this.guardCamera());
  }

  async build(state: AssemblyState): Promise<void> {
    const { scene, materials, textures, labels, rig } = this.dependencies;
    this.dispose();
    const generation = this.generation;
    const invalidate = () => this.dependencies.invalidate();
    const compile = (object: Object3D) => this.compileHidden(object);
    const assembly = await runPaced(
      createAssembly({ materials, textures, invalidate, compile }, state),
    );
    if (generation !== this.generation) {
      assembly.dispose();
      return;
    }
    this.assembly = assembly;
    scene.add(assembly.root);
    labels.attach(assembly.labelAnchors());
    rig.setBounds(regionFromSpec(GORGE_BOUNDS), WATER_Y);
    this.cancelWarmUp = whenIdle(() => assembly.warmUp?.(compile));
  }

  setState(state: AssemblyState): void {
    this.assembly?.setState(state);
  }

  update(deltaSeconds: number): boolean {
    const { camera, controls } = this.dependencies.rig;
    this.guardCamera();
    return (
      this.assembly?.update(deltaSeconds, camera.position.distanceTo(controls.target)) ?? false
    );
  }

  dispose(): void {
    this.generation += 1;
    this.cancelWarmUp();
    this.assembly?.root.removeFromParent();
    this.assembly?.dispose();
    this.assembly = null;
  }

  release(): void {
    this.dispose();
    this.removeGuard();
  }

  private anchorPoint(id: AnchorId): Point | null {
    const anchor = this.assembly?.anchor(id);
    if (!anchor) return null;
    const { x, y, z } = anchor.getWorldPosition(new Vector3());
    return [x, y, z];
  }

  private guardCamera(): void {
    if (liftAboveFloor(this.dependencies.rig.camera.position)) this.dependencies.invalidate();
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
