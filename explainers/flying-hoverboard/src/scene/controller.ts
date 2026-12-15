import { Vector3 } from 'three';
import type { Object3D } from 'three';
import { CameraViews } from '@core/scene/cameraViews';
import { runPaced } from '@core/scene/pacing';
import type { SceneShell } from '@core/scene/shell';
import { whenIdle } from '@core/scene/warmUp';
import type { AnchorId, AssemblyState, CameraView, Point, RegionId } from '../ids';
import { WATER_Y, cameraFloor } from '../model';
import { createAssembly } from './assembly';
import type { Assembly } from './assembly';
import { FOLLOW_VIEWS, cameraViews } from './cameraViews';

export type HoverboardControllerDependencies = Pick<
  SceneShell,
  'scene' | 'materials' | 'textures' | 'labels' | 'rig' | 'viewport' | 'invalidate'
>;

export type ViewFramer = Pick<CameraViews<CameraView, RegionId>, 'frame'>;

const BOUNDS_REGION: RegionId = 'gorge';

export function liftAboveFloor(position: Vector3): boolean {
  const floor = cameraFloor(position.x, position.z);
  if (position.y >= floor) return false;
  position.y = floor;
  return true;
}

export class HoverboardController {
  readonly views: ViewFramer;
  private readonly dependencies: HoverboardControllerDependencies;
  private readonly cameraViews: CameraViews<CameraView, RegionId>;
  private assembly: Assembly | null = null;
  private followed: AnchorId = 'board';
  private cancelWarmUp: () => void = () => {};
  private readonly removeGuard: () => void;
  private generation = 0;

  constructor(dependencies: HoverboardControllerDependencies) {
    this.dependencies = dependencies;
    this.cameraViews = new CameraViews<CameraView, RegionId>(dependencies.rig, {
      views: cameraViews({
        chase: () => this.assembly?.chaseTarget() ?? null,
        anchor: (id) => this.anchorPoint(id),
      }),
      region: (id) => this.assembly?.region(id) ?? null,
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
    const assembly = await runPaced(createAssembly({ materials, textures, invalidate }, state));
    if (generation !== this.generation) {
      assembly.dispose();
      return;
    }
    this.assembly = assembly;
    scene.add(assembly.root);
    labels.attach(assembly.labelAnchors());
    rig.setBounds(assembly.region(BOUNDS_REGION), WATER_Y);
    this.cancelWarmUp = whenIdle(() => assembly.warmUp?.((object) => this.compileHidden(object)));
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
