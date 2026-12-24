import type { Box3, Object3D } from 'three';
import { CameraViews } from '@core/scene/cameraViews';
import { runPaced, yieldToMain } from '@core/scene/pacing';
import type { ViewportSize } from '@core/scene/lens';
import { regionFromSpec } from '@core/scene/regions';
import type { SceneShell } from '@core/scene/shell';
import { whenIdle } from '@core/scene/warmUp';
import type { AreaShape, AssemblyState, CameraView, RegionId } from '../ids';
import { finaleFlash } from '../model/finale';
import { SHELL_ON_STAND, WATER } from '../model/geometry';
import { finaleRegion, regionSpec } from '../model/regions';
import { areaShape } from '../model/shots';
import { createAssembly } from './assembly';
import type { Assembly } from './assembly';
import { MAX_POLAR_ANGLE, cameraViews, polarLimit } from './cameraViews';
import { Curtain } from './curtain';
import { FlashGate } from './flashGate';
import type { ShownPicture } from './presentLabels';
import { prefersReducedMotion } from '../reducedMotion';
import { ViewSwitch } from './viewSwitch';

export type FireworkControllerDependencies = Pick<
  SceneShell,
  'scene' | 'materials' | 'textures' | 'labels' | 'rig' | 'viewport' | 'invalidate'
>;

function wantedFlash({ finale, packing, reading }: AssemblyState): number {
  return finale === null ? reading.burst.flash : finaleFlash(packing, finale);
}

export interface ViewFramer {
  frame(view: CameraView, animate: boolean): void;
}

export class FireworkController {
  readonly views: ViewFramer = { frame: (_view, animate) => this.frameAgain(animate) };
  private readonly dependencies: FireworkControllerDependencies;
  private readonly still = prefersReducedMotion();
  private readonly cameraViews: CameraViews<CameraView, RegionId>;
  private readonly curtain = new Curtain();
  private readonly flash = new FlashGate(this.still);
  private readonly removers: readonly (() => void)[];
  private assembly: Assembly | null = null;
  private state: AssemblyState | null = null;
  private wanted: CameraView = 'bench';
  private viewSwitch: ViewSwitch | null = null;
  private shape: AreaShape;
  private shareLeftOfGauge = 1;
  private movedByReader = false;
  private drawn = false;
  private framing = false;
  private cancelWarmUp: () => void = () => {};
  private generation = 0;

  constructor(dependencies: FireworkControllerDependencies) {
    const { rig, scene, viewport } = dependencies;
    this.dependencies = dependencies;
    this.shape = areaShape(rig.framing());
    this.cameraViews = new CameraViews<CameraView, RegionId>(rig, {
      views: cameraViews((id) => this.region(id)),
      region: (id) => this.region(id),
      anchor: () => this.assembly?.anchor('shell') ?? null,
    });
    scene.add(this.curtain.mesh);
    this.removers = [
      rig.onChange(() => this.guardCamera()),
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
    this.state = state;
    scene.add(assembly.root);
    rig.setBounds(assembly.region('path'), WATER.level);
    labels.attach(assembly.labelAnchors());
    this.cancelWarmUp = whenIdle(() => assembly.warmUp((object) => this.compileHidden(object)));
  }

  setState(state: AssemblyState, view: CameraView): void {
    this.state = state;
    this.wanted = view;
    this.viewSwitch?.want(view);
    if (!this.viewSwitch?.leaving) this.assembly?.setState(state);
  }

  update(deltaSeconds: number): boolean {
    const { assembly, viewSwitch, state } = this;
    if (!assembly || !viewSwitch || !state) return false;
    this.drawn = true;
    const cut = viewSwitch.advance(deltaSeconds);
    if (cut !== 'stay') {
      assembly.setState(state);
      this.present(viewSwitch.view, cut === 'glide');
    }
    this.curtain.close(viewSwitch.closed);
    assembly.setFlash(this.flash.advance(wantedFlash(state), deltaSeconds));
    this.guardCamera();
    const easing = assembly.update(deltaSeconds);
    return easing || viewSwitch.moving || this.flash.moving;
  }

  get shown(): ShownPicture | null {
    const { state, viewSwitch, shape } = this;
    if (!state || !viewSwitch) return null;
    return { state, shape, view: viewSwitch.view, closed: viewSwitch.closed };
  }

  dispose(): void {
    this.removers.forEach((remove) => remove());
    this.clear();
    this.curtain.dispose();
  }

  private clear(): void {
    this.generation += 1;
    this.cancelWarmUp();
    this.assembly?.root.removeFromParent();
    this.assembly?.dispose();
    this.assembly = null;
    this.viewSwitch = null;
  }

  private region(id: RegionId): Box3 {
    if (id === 'finaleFrame') return regionFromSpec(finaleRegion(this.shareLeftOfGauge));
    const frame = { shell: SHELL_ON_STAND, burstHeight: 0, shape: this.shape };
    return this.assembly?.region(id) ?? regionFromSpec(regionSpec(id, frame));
  }

  private frameAgain(animate: boolean): void {
    if (!this.viewSwitch) {
      this.viewSwitch = new ViewSwitch(this.wanted, this.still);
      this.present(this.wanted, false);
    } else if (this.viewSwitch.view === this.wanted) {
      this.dependencies.rig.update(0);
      this.present(this.wanted, animate);
    }
  }

  private present(view: CameraView, animate: boolean): void {
    this.framing = true;
    this.assembly?.show(view, this.shape);
    this.dependencies.rig.controls.maxPolarAngle = MAX_POLAR_ANGLE;
    this.cameraViews.frame(view, animate && !this.still);
    this.framing = false;
    this.guardCamera();
    this.movedByReader = false;
  }

  private fitAgain({ width, safe }: ViewportSize): void {
    this.shareLeftOfGauge = 1 - safe.right / Math.max(width - safe.left, 1);
    const shape = areaShape(this.dependencies.rig.framing());
    const reshaped = shape !== this.shape;
    this.shape = shape;
    if (!this.viewSwitch || (this.movedByReader && !reshaped)) return;
    this.present(this.viewSwitch.view, this.drawn && !reshaped);
  }

  private readonly leaveToReader = (): void => {
    this.movedByReader = true;
  };

  private cameraDistance(): number {
    const { camera, controls } = this.dependencies.rig;
    return camera.position.distanceTo(controls.target);
  }

  private guardCamera(): void {
    if (this.framing) return;
    const { controls } = this.dependencies.rig;
    controls.maxPolarAngle = polarLimit(controls.target.y, this.cameraDistance());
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
