import type { Box3, Object3D } from 'three';
import { clamp, easeInOutCubic } from '@core/math';
import { CameraViews } from '@core/scene/cameraViews';
import type { CameraPose } from '@core/scene/frameBox';
import { runPaced, yieldToMain } from '@core/scene/pacing';
import { regionFromSpec } from '@core/scene/regions';
import type { SceneShell } from '@core/scene/shell';
import { whenIdle } from '@core/scene/warmUp';
import type { AssemblyState, CameraView, MachineId, RegionId } from '../ids';
import { FLOOR_Y } from '../model/geometry';
import { OPENING } from '../model/opening';
import { REGION_BOXES } from '../model/regions';
import { createAssembly } from './assembly';
import type { Assembly } from './assembly';
import { cameraViews, lensZoom, polarLimit, viewPose } from './cameraViews';
import type { Screen, ShotSource } from './cameraViews';
import { prefersReducedMotion } from '@core/reducedMotion';

export type FusionControllerDependencies = Pick<
  SceneShell,
  'scene' | 'materials' | 'labels' | 'rig' | 'viewport' | 'invalidate'
>;

export interface ViewFramer {
  frame(view: CameraView, animate: boolean, variant?: string): void;
}

interface Framed {
  view: CameraView;
  machine: MachineId;
  openingRun: number;
}

interface Glide {
  from: CameraPose;
  fromClosed: boolean;
  elapsed: number;
}

const DESKTOP_QUERY = '(min-width: 900px)';

function currentScreen(): Screen {
  return window.matchMedia(DESKTOP_QUERY).matches ? 'desktop' : 'phone';
}

export class FusionController {
  readonly views: ViewFramer = {
    frame: (view, animate, variant) => {
      this.variant = variant;
      this.frame(view, animate);
    },
  };
  private readonly dependencies: FusionControllerDependencies;
  private readonly source: ShotSource;
  private readonly cameraViews: CameraViews<CameraView, RegionId>;
  private readonly stopGuard: () => void;
  private assembly: Assembly | null = null;
  private state: AssemblyState | null = null;
  private variant: string | undefined;
  private framed: Framed | null = null;
  private glide: Glide | null = null;
  private cancelWarmUp: () => void = () => {};
  private generation = 0;

  constructor(dependencies: FusionControllerDependencies) {
    this.dependencies = dependencies;
    this.source = {
      region: (id) => this.region(id),
      machine: () => this.state?.machine ?? 'closed',
      variant: () => this.variant,
      screen: currentScreen,
    };
    this.cameraViews = new CameraViews<CameraView, RegionId>(dependencies.rig, {
      views: cameraViews(this.source),
      region: (id) => this.region(id),
    });
    this.stopGuard = dependencies.rig.onChange(() => this.guardCamera());
    dependencies.rig.controls.addEventListener('start', this.stopGlide);
  }

  async build(state: AssemblyState): Promise<void> {
    const { scene, materials, labels, rig, viewport } = this.dependencies;
    this.clear();
    const generation = this.generation;
    await yieldToMain();
    if (generation !== this.generation) return;
    const resources = {
      materials,
      camera: rig.camera.position,
      software: viewport.quality.software,
    };
    const assembly = await runPaced(createAssembly(resources, state));
    if (generation !== this.generation) {
      assembly.dispose();
      return;
    }
    this.assembly = assembly;
    this.state = state;
    scene.add(assembly.root);
    rig.setBounds(assembly.region('hall'), FLOOR_Y);
    labels.attach(assembly.labelAnchors());
    this.cancelWarmUp = whenIdle(() => assembly.warmUp?.((object) => this.compileHidden(object)));
  }

  setState(state: AssemblyState): void {
    this.state = state;
    this.assembly?.setState(state);
  }

  update(deltaSeconds: number): boolean {
    const gliding = this.advanceGlide(deltaSeconds);
    this.guardCamera();
    const easing = this.assembly?.update(deltaSeconds) ?? false;
    return easing || gliding;
  }

  get shown(): AssemblyState | null {
    return this.assembly && this.state;
  }

  get dim(): number {
    return this.assembly?.dim ?? 0;
  }

  get opening(): boolean {
    return this.glide !== null && this.glide.fromClosed;
  }

  dispose(): void {
    this.dependencies.rig.controls.removeEventListener('start', this.stopGlide);
    this.stopGuard();
    this.clear();
  }

  private clear(): void {
    this.generation += 1;
    this.cancelWarmUp();
    this.assembly?.root.removeFromParent();
    this.assembly?.dispose();
    this.assembly = null;
    this.framed = null;
    this.glide = null;
  }

  private region(id: RegionId): Box3 {
    return this.assembly?.region(id) ?? regionFromSpec(REGION_BOXES[id]);
  }

  private frame(view: CameraView, animate: boolean): void {
    const { machine, openingRun } = this.state ?? { machine: 'closed', openingRun: 0 };
    const before = this.framed;
    this.framed = { view, machine, openingRun };
    this.glide = null;
    this.setLens(view);
    if (prefersReducedMotion()) {
      this.cameraViews.frame(view, false);
      this.guardCamera();
      return;
    }
    const staysInHall = view === 'hall' && before?.view === 'hall';
    if (view === 'hall' && machine === 'parted' && openingRun !== before?.openingRun) {
      this.startGlide({ from: this.closedPose(), fromClosed: true, elapsed: -OPENING.hold });
    } else if (staysInHall && machine !== before.machine) {
      this.startGlide({ from: this.currentPose(), fromClosed: false, elapsed: 0 });
    } else if (view === 'hall' && machine === 'parted' && before?.machine === 'closed') {
      this.startGlide({ from: this.closedPose(), fromClosed: true, elapsed: 0 });
    } else {
      this.cameraViews.frame(view, animate && !this.crossesWall(before, view));
    }
    this.guardCamera();
  }

  private setLens(view: CameraView): void {
    const { camera } = this.dependencies.rig;
    const zoom = lensZoom(view);
    if (camera.zoom === zoom) return;
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
  }

  private crossesWall(before: Framed | null, view: CameraView): boolean {
    return (before?.view === 'inside') !== (view === 'inside');
  }

  private startGlide(glide: Glide): void {
    this.cameraViews.frame('hall', false);
    this.dependencies.rig.jumpTo(glide.from);
    this.glide = glide;
    this.dependencies.invalidate();
  }

  private advanceGlide(deltaSeconds: number): boolean {
    if (!this.glide) return false;
    const { rig } = this.dependencies;
    const elapsed = this.glide.elapsed + deltaSeconds;
    const { from } = this.glide;
    const to = viewPose('hall', this.source, rig.framing());
    const share = easeInOutCubic(clamp(elapsed / OPENING.move, 0, 1));
    rig.jumpTo({
      position: from.position.clone().lerp(to.position, share),
      target: from.target.clone().lerp(to.target, share),
    });
    this.glide = elapsed < OPENING.move ? { ...this.glide, elapsed } : null;
    return this.glide !== null;
  }

  private readonly stopGlide = (): void => {
    this.glide = null;
  };

  private closedPose(): CameraPose {
    return viewPose('hall', this.source, this.dependencies.rig.framing(), 'closed');
  }

  private currentPose(): CameraPose {
    const { camera, controls } = this.dependencies.rig;
    return { position: camera.position.clone(), target: controls.target.clone() };
  }

  private cameraDistance(): number {
    const { camera, controls } = this.dependencies.rig;
    return camera.position.distanceTo(controls.target);
  }

  private guardCamera(): void {
    const { controls } = this.dependencies.rig;
    controls.maxPolarAngle = polarLimit(controls.target.y, this.cameraDistance(), FLOOR_Y);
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
