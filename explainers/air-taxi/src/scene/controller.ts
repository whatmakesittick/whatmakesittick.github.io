import type { Object3D } from 'three';
import { CameraViews } from '@core/scene/cameraViews';
import { CAMERA_TWEEN_SECONDS } from '@core/scene/constants';
import { runPaced, yieldToMain } from '@core/scene/pacing';
import type { SceneShell } from '@core/scene/shell';
import { whenIdle } from '@core/scene/warmUp';
import type { AssemblyState, CameraView, RegionId } from '../ids';
import { createAssembly } from './assembly';
import type { Assembly } from './assembly';
import { CAMERA_VIEWS } from './cameraViews';
import {
  MAX_POLAR_ANGLE,
  cameraPolarLimit,
  floorUnder,
  nearPlaneChanged,
  nearPlaneFor,
} from './ground';
import { useViewSides } from './partInfo';

export type AirTaxiControllerDependencies = Pick<
  SceneShell,
  'scene' | 'materials' | 'textures' | 'labels' | 'rig' | 'viewport' | 'invalidate'
>;

export interface ViewFramer {
  frame(view: CameraView, animate: boolean, variant?: string): void;
}

const CUT_BEYOND_M = 300;
const MS_PER_SECOND = 1000;
const CUT_BEYOND_VIEW_DISTANCES = 0.5;

export class AirTaxiController {
  readonly views: ViewFramer;
  private readonly dependencies: AirTaxiControllerDependencies;
  private readonly cameraViews: CameraViews<CameraView, RegionId>;
  private readonly stopGuard: () => void;
  private assembly: Assembly | null = null;
  private view: CameraView | null = null;
  private framing = false;
  private landingUntil = 0;
  private cancelWarmUp: () => void = () => {};
  private generation = 0;

  constructor(dependencies: AirTaxiControllerDependencies) {
    this.dependencies = dependencies;
    this.cameraViews = new CameraViews<CameraView, RegionId>(dependencies.rig, {
      views: CAMERA_VIEWS,
      region: (id) => this.assembly?.region(id) ?? null,
      anchor: () => this.followed(),
    });
    this.stopGuard = dependencies.rig.onChange(() => {
      if (!this.framing) this.guardCamera();
    });
    this.views = { frame: (view, animate) => this.frame(view, animate) };
    dependencies.rig.controls.addEventListener('start', this.land);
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
      camera: rig.camera.position,
      software: viewport.quality.software,
      invalidate: () => this.dependencies.invalidate(),
    };
    const assembly = await runPaced(createAssembly(resources, state));
    if (generation !== this.generation) {
      assembly.dispose();
      return;
    }
    this.assembly = assembly;
    scene.add(assembly.root);
    labels.attach(assembly.labelAnchors());
    this.cancelWarmUp = whenIdle(() => assembly.warmUp?.((object) => this.compileHidden(object)));
  }

  setState(state: AssemblyState): void {
    this.assembly?.setState(state);
  }

  update(deltaSeconds: number): boolean {
    const distance = this.cameraDistance();
    this.guardCamera();
    this.fitNearPlane(distance);
    return this.assembly?.update(deltaSeconds, distance) ?? false;
  }

  dispose(): void {
    this.dependencies.rig.controls.removeEventListener('start', this.land);
    this.stopGuard();
    this.clear();
  }

  private clear(): void {
    this.generation += 1;
    this.cancelWarmUp();
    this.assembly?.root.removeFromParent();
    this.assembly?.dispose();
    this.assembly = null;
  }

  private followed(): Object3D | null {
    if (!this.assembly || !this.view) return null;
    return this.assembly.anchor(CAMERA_VIEWS[this.view].anchor);
  }

  private frame(view: CameraView, animate: boolean): void {
    this.view = view;
    useViewSides(view);
    this.framing = true;
    this.dependencies.rig.controls.maxPolarAngle = MAX_POLAR_ANGLE;
    const tween = animate && !this.farFrom(view);
    this.cameraViews.frame(view, tween);
    this.landingUntil = tween ? performance.now() + CAMERA_TWEEN_SECONDS * MS_PER_SECOND : 0;
    this.framing = false;
    this.guardCamera();
  }

  private readonly land = (): void => {
    if (!this.view || performance.now() > this.landingUntil) return;
    this.landingUntil = 0;
    this.framing = true;
    this.cameraViews.frame(this.view, false);
    this.framing = false;
  };

  private farFrom(view: CameraView): boolean {
    const pose = this.cameraViews.pose(view);
    const { target } = this.dependencies.rig.controls;
    if (!pose) return false;
    const reach = pose.position.distanceTo(pose.target) * CUT_BEYOND_VIEW_DISTANCES;
    return pose.target.distanceTo(target) > Math.min(CUT_BEYOND_M, reach);
  }

  private cameraDistance(): number {
    const { camera, controls } = this.dependencies.rig;
    return camera.position.distanceTo(controls.target);
  }

  private guardCamera(): void {
    const { camera, controls } = this.dependencies.rig;
    const heightAt = this.assembly ? this.assembly.floorAt : () => 0;
    const floor = floorUnder(camera.position.x, camera.position.z, heightAt);
    controls.maxPolarAngle = cameraPolarLimit(controls.target.y, this.cameraDistance(), floor);
  }

  private fitNearPlane(distance: number): void {
    const { camera } = this.dependencies.rig;
    const near = nearPlaneFor(distance);
    if (!nearPlaneChanged(camera.near, near)) return;
    camera.near = near;
    camera.updateProjectionMatrix();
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
