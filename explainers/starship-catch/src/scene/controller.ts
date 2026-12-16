import { Object3D } from 'three';
import { CameraViews } from '@core/scene/cameraViews';
import { runPaced, yieldToMain } from '@core/scene/pacing';
import type { SceneShell } from '@core/scene/shell';
import { whenIdle } from '@core/scene/warmUp';
import type { AssemblyState, CameraView, ChaseTarget, RegionId, VehicleReading } from '../ids';
import { CATCH } from '../model';
import { createAssembly } from './assembly';
import type { Assembly } from './assembly';
import { FOLLOWED_ANCHORS, cameraViews } from './cameraViews';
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

const BOUNDS_REGION: RegionId = 'site';
const FLOOR_Y = 0;
const CUT_BEYOND_M = 600;
const HULL_BACKDROP_VIEWS: ReadonlySet<CameraView> = new Set<CameraView>(['catchClose', 'bayLow']);

export class StarshipCatchController {
  readonly views: ViewFramer;
  private readonly dependencies: StarshipCatchControllerDependencies;
  private readonly cameraViews: CameraViews<CameraView, RegionId>;
  private readonly specs = cameraViews({
    chase: () => this.chase,
    beamTop: () => (this.assembly ? this.beamTop : null),
  });
  private readonly ground: GroundGuard;
  private readonly chaseAnchor = new Object3D();
  private assembly: Assembly | null = null;
  private chase: ChaseTarget | null = null;
  private beamTop: number = CATCH.boosterBeamTop;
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
    this.cameraViews = new CameraViews<CameraView, RegionId>(dependencies.rig, {
      views: this.specs,
      region: (id) => this.assembly?.region(id).clone() ?? null,
      anchor: () => this.followedAnchor(),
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
    const assembly = await runPaced(createAssembly({ materials, textures, invalidate }, state));
    if (generation !== this.generation) {
      assembly.dispose();
      return;
    }
    this.assembly = assembly;
    this.setChase(state);
    scene.add(assembly.root);
    labels.attach(assembly.labelAnchors());
    rig.setBounds(assembly.region(BOUNDS_REGION), FLOOR_Y);
    this.cancelWarmUp = whenIdle(() => assembly.warmUp?.((object) => this.compileHidden(object)));
  }

  setState(state: AssemblyState): void {
    this.assembly?.setState(state);
    this.setChase(state);
  }

  update(deltaSeconds: number): boolean {
    this.ground.update();
    const { camera, controls } = this.dependencies.rig;
    const distance = camera.position.distanceTo(controls.target);
    const moving = this.assembly?.update(deltaSeconds, distance) ?? false;
    this.hullRoom.update(this.roomyVehicle(), camera, this.stage);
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

  private setChase(state: AssemblyState): void {
    this.vehicle = state.run.vehicle;
    this.chase = chaseTargetAt(state.phase, state.run.vehicle);
    this.beamTop = state.run.arms.beamTop;
    this.chaseAnchor.position.set(...this.chase.position);
    this.chaseAnchor.updateMatrixWorld();
  }

  private followedAnchor(): Object3D | null {
    const anchor = this.view ? FOLLOWED_ANCHORS[this.view] : undefined;
    if (!anchor) return this.chaseAnchor;
    return this.assembly?.anchor(anchor) ?? null;
  }

  private frame(view: CameraView, animate: boolean, variant?: string): void {
    this.view = view;
    useViewSides(view);
    this.ground.release();
    this.cameraViews.frame(view, animate && !this.farFrom(view, variant), variant);
    this.ground.track(this.specs[view].follow ? this.followedAnchor() : null);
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
