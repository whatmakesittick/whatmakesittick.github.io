import { Object3D } from 'three';
import { CameraViews } from '@core/scene/cameraViews';
import { runPaced, yieldToMain } from '@core/scene/pacing';
import type { SceneShell } from '@core/scene/shell';
import { whenIdle } from '@core/scene/warmUp';
import type { AssemblyState, CameraView, VehicleReading } from '../ids';
import { createAssembly } from './assembly';
import type { Assembly } from './assembly';
import { cameraViews, viewAnchor } from './cameraViews';
import type { Subject } from './cameraViews';
import { chaseTargetAt } from './follow';
import { GroundGuard } from './ground';
import { useViewSides } from './partInfo';
import { HullRoom, isPhoneStage } from './runLabels';

export type StarshipCatchControllerDependencies = Pick<
  SceneShell,
  'scene' | 'materials' | 'textures' | 'labels' | 'rig' | 'viewport' | 'invalidate'
>;

export interface ViewFramer {
  frame(view: CameraView, animate: boolean, variant?: string): void;
}

const FLOOR_Y = 0;
const CUT_BEYOND_M = 600;
const HULL_BACKDROP_VIEWS: ReadonlySet<CameraView> = new Set<CameraView>(['catchClose', 'bayLow']);

export class StarshipCatchController {
  readonly views: ViewFramer;
  private readonly dependencies: StarshipCatchControllerDependencies;
  private readonly cameraViews: CameraViews<CameraView, never>;
  private readonly specs = cameraViews(() => (this.assembly ? this.subject : null));
  private readonly ground: GroundGuard;
  private readonly anchor = new Object3D();
  private assembly: Assembly | null = null;
  private subject: Subject | null = null;
  private view: CameraView | null = null;
  private vehicle: VehicleReading | null = null;
  private stage = { width: 1, height: 1 };
  private readonly hullRoom: HullRoom;
  private readonly stopSizing: () => void;
  private cancelWarmUp: () => void = () => {};
  private generation = 0;

  constructor(dependencies: StarshipCatchControllerDependencies) {
    this.dependencies = dependencies;
    this.ground = new GroundGuard(dependencies.rig);
    this.hullRoom = new HullRoom(dependencies.labels);
    this.stopSizing = dependencies.viewport.onResize(({ width, height }) => {
      this.stage = { width, height };
    });
    this.cameraViews = new CameraViews<CameraView, never>(dependencies.rig, {
      views: this.specs,
      region: () => null,
      anchor: () => this.anchor,
    });
    this.views = { frame: (view, animate, variant) => this.frame(view, animate, variant) };
  }

  async build(state: AssemblyState): Promise<void> {
    const { scene, materials, textures, labels, rig } = this.dependencies;
    this.clear();
    const generation = this.generation;
    await yieldToMain();
    if (generation !== this.generation) return;
    const invalidate = () => this.dependencies.invalidate();
    const camera = rig.camera.position;
    const resources = { materials, textures, camera, invalidate };
    const assembly = await runPaced(createAssembly(resources, state));
    if (generation !== this.generation) {
      assembly.dispose();
      return;
    }
    this.assembly = assembly;
    this.setSubject(state);
    scene.add(assembly.root);
    labels.attach(assembly.labelAnchors());
    rig.setBounds(assembly.bounds, FLOOR_Y);
    this.cancelWarmUp = whenIdle(() => assembly.warmUp?.((object) => this.compileHidden(object)));
  }

  setState(state: AssemblyState): void {
    this.assembly?.setState(state);
    this.setSubject(state);
  }

  update(deltaSeconds: number): boolean {
    this.ground.update();
    const moving = this.assembly?.update(deltaSeconds) ?? false;
    this.hullRoom.update(this.roomyVehicle(), this.dependencies.rig.camera, this.stage);
    return moving;
  }

  dispose(): void {
    this.stopSizing();
    this.clear();
    this.ground.dispose();
  }

  private clear(): void {
    this.generation += 1;
    this.cancelWarmUp();
    this.assembly?.root.removeFromParent();
    this.assembly?.dispose();
    this.assembly = null;
  }

  private roomyVehicle(): VehicleReading | null {
    const backdrop = this.view !== null && HULL_BACKDROP_VIEWS.has(this.view);
    return isPhoneStage(this.stage.width) && !backdrop ? this.vehicle : null;
  }

  private setSubject({ phase, run }: AssemblyState): void {
    this.vehicle = run.vehicle;
    this.subject = { chase: chaseTargetAt(phase, run.vehicle), beamTop: run.arms.beamTop };
    this.placeAnchor();
  }

  private placeAnchor(): void {
    if (!this.view || !this.subject) return;
    this.anchor.position.copy(viewAnchor(this.view, this.subject));
    this.anchor.updateMatrixWorld();
  }

  private frame(view: CameraView, animate: boolean, variant?: string): void {
    this.view = view;
    this.placeAnchor();
    useViewSides(view);
    this.ground.release();
    this.cameraViews.frame(view, animate && !this.farFrom(view, variant), variant);
    this.ground.track(this.anchor);
  }

  private farFrom(view: CameraView, variant?: string): boolean {
    const pose = this.cameraViews.pose(view, variant);
    const { target } = this.dependencies.rig.controls;
    return pose !== null && pose.target.distanceTo(target) > CUT_BEYOND_M;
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
