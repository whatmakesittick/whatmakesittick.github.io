import type { Box3, Object3D } from 'three';
import { CameraViews } from '@core/scene/cameraViews';
import { Curtain } from '@core/scene/curtain';
import type { CameraPose } from '@core/scene/frameBox';
import { runPaced, yieldToMain } from '@core/scene/pacing';
import { NO_SAFE_AREA } from '@core/scene/lens';
import type { FramingSlopes, ViewportSize } from '@core/scene/lens';
import { regionFromSpec } from '@core/scene/regions';
import type { SceneShell } from '@core/scene/shell';
import { whenIdle } from '@core/scene/warmUp';
import type { AreaShape, AssemblyState, CameraView, RegionId } from '../ids';
import { finaleFlash } from '../model/finale';
import { SHELL_ON_STAND, WATER } from '../model/geometry';
import { burstReach, finaleRegion, regionSpec } from '../model/regions';
import type { BurstReach } from '../model/regions';
import { areaShape } from '../model/shots';
import { createAssembly } from './assembly';
import type { Assembly, CloseUpSubject } from './assembly';
import { poseBesideCard } from './burstRoom';
import { MAX_POLAR_ANGLE, cameraViews, finaleShare, followsShell, polarLimit } from './cameraViews';
import type { CloseUpCard } from './closeUpCard';
import { FlashGate } from './flashGate';
import { isSmall } from './presentLabels';
import type { ShownPicture } from './presentLabels';
import { prefersReducedMotion } from '@core/reducedMotion';
import { ViewSwitch } from './viewSwitch';

export type FireworkControllerDependencies = Pick<
  SceneShell,
  'scene' | 'materials' | 'textures' | 'labels' | 'rig' | 'viewport' | 'invalidate'
> & { card: Pick<CloseUpCard, 'area' | 'onResize'> };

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
  private readonly curtain: Curtain;
  private readonly flash = new FlashGate(this.still);
  private readonly removers: readonly (() => void)[];
  private assembly: Assembly | null = null;
  private state: AssemblyState | null = null;
  private wanted: CameraView = 'bench';
  private viewSwitch: ViewSwitch | null = null;
  private shape: AreaShape;
  private size: ViewportSize = { width: 1, height: 1, safe: NO_SAFE_AREA };
  private framedReach: BurstReach | null = null;
  private movedByReader = false;
  private drawn = false;
  private framing = false;
  private cancelWarmUp: () => void = () => {};
  private generation = 0;

  constructor(dependencies: FireworkControllerDependencies) {
    const { rig, scene, viewport, card } = dependencies;
    this.dependencies = dependencies;
    this.shape = areaShape(rig.framing());
    this.curtain = new Curtain(rig.camera);
    this.cameraViews = new CameraViews<CameraView, RegionId>(rig, {
      views: cameraViews(
        (id) => this.region(id),
        (slopes) => this.poseBesideCard(slopes),
      ),
      region: (id) => this.region(id),
      anchor: () => this.assembly?.anchor('shell') ?? null,
    });
    scene.add(this.curtain.mesh);
    this.removers = [
      rig.onChange(() => this.guardCamera()),
      viewport.onResize((size) => this.fitAgain(size)),
      card.onResize(() => this.makeRoomForCard()),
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
    if (this.viewSwitch?.leaving) return;
    this.assembly?.setState(state);
    this.keepUpWithShell();
  }

  update(deltaSeconds: number): boolean {
    const { assembly, viewSwitch, state } = this;
    if (!assembly || !viewSwitch || !state) return false;
    this.drawn = true;
    const cut = viewSwitch.advance(deltaSeconds);
    if (cut !== 'stay') {
      assembly.setState(state);
      this.present(viewSwitch.view, cut === 'glide');
    } else if (this.hasOtherReach(viewSwitch, state)) {
      this.present(viewSwitch.view, true);
    }
    this.curtain.close(viewSwitch.closed);
    assembly.setFlash(this.flash.advance(wantedFlash(state), deltaSeconds));
    this.guardCamera();
    const easing = assembly.update(deltaSeconds);
    return easing || viewSwitch.moving || this.flash.moving;
  }

  get closeUp(): CloseUpSubject | null {
    return this.assembly?.closeUp ?? null;
  }

  get shown(): ShownPicture | null {
    const { state, viewSwitch, shape, size } = this;
    if (!state || !viewSwitch) return null;
    const { view, closed } = viewSwitch;
    return { state, shape, small: isSmall(size), view, closed };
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
    if (id === 'finaleFrame') return regionFromSpec(finaleRegion(finaleShare(this.size)));
    const frame = { shell: SHELL_ON_STAND, burstHeight: 0, shape: this.shape };
    return this.assembly?.region(id) ?? regionFromSpec(regionSpec(id, frame));
  }

  private poseBesideCard(slopes: FramingSlopes): CameraPose | null {
    const { state, size, dependencies } = this;
    return state && poseBesideCard(state, size, slopes, dependencies.card.area);
  }

  private hasOtherReach({ view, leaving }: ViewSwitch, { packing }: AssemblyState): boolean {
    if (view !== 'pair' || leaving || this.movedByReader) return false;
    return burstReach(packing) !== this.framedReach;
  }

  private makeRoomForCard(): void {
    if (this.viewSwitch?.view !== 'pair' || this.movedByReader) return;
    this.present('pair', this.drawn);
  }

  private keepUpWithShell(): void {
    if (this.viewSwitch && followsShell(this.viewSwitch.view)) this.dependencies.rig.update(0);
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
    this.framedReach = this.state && burstReach(this.state.packing);
    this.guardCamera();
    this.movedByReader = false;
  }

  private fitAgain(size: ViewportSize): void {
    this.size = size;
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
