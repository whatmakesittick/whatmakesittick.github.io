import { Object3D } from 'three';
import type { Vector3 } from 'three';
import { CameraViews } from '@core/scene/cameraViews';
import type { CameraPose } from '@core/scene/frameBox';
import type { FramingSlopes } from '@core/scene/lens';
import { runPaced, yieldToMain } from '@core/scene/pacing';
import type { SceneShell } from '@core/scene/shell';
import { whenIdle } from '@core/scene/warmUp';
import type { AssemblyState, CameraView, Point, RegionId } from '../ids';
import { CUT_BY_VIEW, D_START, SHAFT } from '../model';
import type { FrameContext } from '../model';
import { createAssembly } from './assembly';
import type { Assembly } from './assembly';
import { cameraViews, canTween, frameOf, shaftAnchorZ, shaftPose, shownView } from './cameraViews';
import type { ShaftView } from './cameraViews';
import type { Swing } from './clamp';
import { FREE_SWING, clampViewCamera, samePoint, shaftSwing } from './clamp';

export type TunnelControllerDependencies = Pick<
  SceneShell,
  'scene' | 'materials' | 'textures' | 'labels' | 'rig' | 'viewport' | 'invalidate'
>;

export type ViewFramer = Pick<CameraViews<CameraView, RegionId>, 'frame'>;

const TARGET_FLOOR_Y = SHAFT.floorY;
const SOFTWARE_MAX_PIXELS = 200_000;
const START_CONTEXT: FrameContext = { distance: D_START, surfaceTop: 0 };

function pointOf({ x, y, z }: Vector3): Point {
  return [x, y, z];
}

export class TunnelController {
  readonly views: ViewFramer;
  private readonly dependencies: TunnelControllerDependencies;
  private readonly cameraViews: CameraViews<CameraView, RegionId>;
  private readonly shaftAnchor = new Object3D();
  private readonly removeGuard: () => void;
  private readonly removeResize: () => void;
  private assembly: Assembly | null = null;
  private view: CameraView | null = null;
  private asked: CameraView | null = null;
  private state: AssemblyState | null = null;
  private context: FrameContext = START_CONTEXT;
  private cancelWarmUp: () => void = () => {};
  private generation = 0;

  constructor(dependencies: TunnelControllerDependencies) {
    this.dependencies = dependencies;
    this.cameraViews = new CameraViews<CameraView, RegionId>(dependencies.rig, {
      views: cameraViews((view, slopes) => this.shaftPose(view, slopes)),
      region: (id) => this.assembly?.region(id) ?? null,
      anchor: () => this.shaftAnchor,
    });
    this.views = { frame: (view, animate, variant) => this.frameView(view, animate, variant) };
    this.removeGuard = dependencies.rig.onChange(() => this.guardCamera());
    const { viewport } = dependencies;
    this.removeResize = viewport.quality?.software
      ? viewport.onResize(({ width, height }) => this.capPixels(width, height))
      : () => {};
  }

  async build(state: AssemblyState): Promise<void> {
    const { scene, materials, textures, labels, rig, viewport } = this.dependencies;
    this.clear();
    const generation = this.generation;
    await yieldToMain();
    if (generation !== this.generation) return;
    const invalidate = () => this.dependencies.invalidate();
    const software = viewport.quality?.software ?? false;
    const resources = { materials, textures, camera: rig.camera.position, invalidate, software };
    this.follow(state);
    const assembly = await runPaced(createAssembly(resources, this.shown(state)));
    if (generation !== this.generation) {
      assembly.dispose();
      return;
    }
    this.assembly = assembly;
    scene.add(assembly.root);
    labels.attach(assembly.labelAnchors());
    rig.setBounds(assembly.bounds, TARGET_FLOOR_Y);
    this.cancelWarmUp = whenIdle(() => assembly.warmUp?.((object) => this.compileHidden(object)));
  }

  setState(state: AssemblyState): void {
    this.follow(state);
    const view =
      this.asked && this.assembly ? shownView(this.asked, state.run.distance) : this.view;
    this.assembly?.setState(this.shown(state, view));
    if (view && view !== this.view) this.frameShown(view, false);
  }

  update(deltaSeconds: number): boolean {
    const moving = this.assembly?.update(deltaSeconds, this.cameraDistance()) ?? false;
    this.guardCamera();
    return moving;
  }

  dispose(): void {
    this.removeGuard();
    this.removeResize();
    this.clear();
  }

  private capPixels(width: number, height: number): void {
    const { renderer } = this.dependencies.viewport;
    renderer.setPixelRatio(Math.min(1, Math.sqrt(SOFTWARE_MAX_PIXELS / (width * height))));
    renderer.setSize(width, height, false);
    this.dependencies.invalidate();
  }

  private clear(): void {
    this.generation += 1;
    this.cancelWarmUp();
    this.assembly?.root.removeFromParent();
    this.assembly?.dispose();
    this.assembly = null;
  }

  private follow(state: AssemblyState): void {
    const { run } = state;
    this.state = state;
    this.context = frameOf(run);
    this.shaftAnchor.position.set(0, 0, shaftAnchorZ(run.distance));
    this.shaftAnchor.updateMatrixWorld();
  }

  private shown(state: AssemblyState, view = this.view): AssemblyState {
    return view && view !== this.asked ? { ...state, cut: CUT_BY_VIEW[view] } : state;
  }

  private shaftPose(view: ShaftView, slopes: FramingSlopes): CameraPose | null {
    return this.assembly ? shaftPose(view, this.context, slopes) : null;
  }

  private frameView(view: CameraView, animate: boolean, variant?: string): void {
    const handed = this.view !== this.asked;
    const shown = shownView(view, this.context.distance);
    this.asked = view;
    if (this.state && handed !== (shown !== view)) {
      this.assembly?.setState(this.shown(this.state, shown));
    }
    this.frameShown(shown, animate, variant);
  }

  private frameShown(view: CameraView, animate: boolean, variant?: string): void {
    const tween = animate && canTween(this.view, view);
    this.view = view;
    this.setSwing(FREE_SWING);
    this.cameraViews.frame(view, tween, variant);
    this.guardCamera();
  }

  private cameraDistance(): number {
    const { camera, controls } = this.dependencies.rig;
    return camera.position.distanceTo(controls.target);
  }

  private guardCamera(): void {
    if (!this.view) return;
    const { rig, invalidate } = this.dependencies;
    const { camera, controls } = rig;
    const { distance } = this.context;
    const position = pointOf(camera.position);
    const kept = clampViewCamera(this.view, position, distance);
    this.limitSwing(kept);
    if (samePoint(kept, position)) return;
    camera.position.set(...kept);
    camera.lookAt(controls.target);
    invalidate();
  }

  private limitSwing(camera: Point): void {
    const { target } = this.dependencies.rig.controls;
    this.setSwing(this.view === 'shaftLow' ? shaftSwing(camera, pointOf(target)) : FREE_SWING);
  }

  private setSwing({ min, max }: Swing): void {
    const { controls } = this.dependencies.rig;
    controls.minAzimuthAngle = min;
    controls.maxAzimuthAngle = max;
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
