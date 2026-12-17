import { Vector3 } from 'three';
import type { Object3D } from 'three';
import { CameraViews } from '@core/scene/cameraViews';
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
import type { Deck } from './ground';
import { useViewSides } from './partInfo';

export type AirTaxiControllerDependencies = Pick<
  SceneShell,
  'scene' | 'materials' | 'textures' | 'labels' | 'rig' | 'viewport' | 'invalidate'
>;

export interface ViewFramer {
  frame(view: CameraView, animate: boolean, variant?: string): void;
}

const CUT_BEYOND_M = 300;
const DECK_ANCHORS = ['vdxDeck', 'vmrDeck'] as const;

export class AirTaxiController {
  readonly views: ViewFramer;
  private readonly dependencies: AirTaxiControllerDependencies;
  private readonly cameraViews: CameraViews<CameraView, RegionId>;
  private readonly stopGuard: () => void;
  private readonly deckPoint = new Vector3();
  private assembly: Assembly | null = null;
  private view: CameraView | null = null;
  private decks: readonly Deck[] = [];
  private framing = false;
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
    this.decks = DECK_ANCHORS.map((id) => this.deckOf(assembly.anchor(id)));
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

  private deckOf(anchor: Object3D): Deck {
    const { x, y, z } = anchor.getWorldPosition(this.deckPoint);
    return { x, y, z };
  }

  private frame(view: CameraView, animate: boolean): void {
    this.view = view;
    useViewSides(view);
    this.framing = true;
    this.dependencies.rig.controls.maxPolarAngle = MAX_POLAR_ANGLE;
    this.cameraViews.frame(view, animate && !this.farFrom(view));
    this.framing = false;
    this.guardCamera();
  }

  private farFrom(view: CameraView): boolean {
    const pose = this.cameraViews.pose(view);
    const { target } = this.dependencies.rig.controls;
    return pose !== null && pose.target.distanceTo(target) > CUT_BEYOND_M;
  }

  private cameraDistance(): number {
    const { camera, controls } = this.dependencies.rig;
    return camera.position.distanceTo(controls.target);
  }

  private guardCamera(): void {
    const { camera, controls } = this.dependencies.rig;
    const floor = floorUnder(camera.position.x, camera.position.z, this.decks);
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
