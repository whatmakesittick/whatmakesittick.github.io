import { smoothstep } from '@core/math';
import { runPaced, yieldToMain } from '@core/scene/pacing';
import type { CameraPose } from '@core/scene/frameBox';
import type { SceneShell } from '@core/scene/shell';
import { whenIdle } from '@core/scene/warmUp';
import type { AssemblyState, CameraView, PartId } from '../ids';
import { createAssembly } from './assembly';
import type { Assembly } from './assembly';
import { viewPose } from './cameraViews';
import type { Screen } from './cameraViews';
import { DETAIL_FILES } from './detailFiles';
import { LabelPlaces } from './labelPlaces';
import { glidePath } from './glide';
import type { CameraPath } from './glide';
import { DETAIL_IDS } from './parts/detail';
import type { DetailBuilder, DetailId, Shot } from './parts/detail';
import { PatientLoad } from './patientLoad';
import { partsInPicture } from './presentLabels';

export type StationControllerDependencies = Pick<
  SceneShell,
  'scene' | 'materials' | 'labels' | 'rig' | 'viewport' | 'lighting' | 'invalidate'
>;

export interface ViewFramer {
  frame(view: CameraView, animate: boolean): void;
}

interface Glide {
  path: CameraPath;
  elapsed: number;
}

const GLIDE_SECONDS = 2.4;
const LABELS_RETURN_AT = 0.72;
const NO_FLOOR = Number.NEGATIVE_INFINITY;
const NO_PARTS: readonly PartId[] = [];
const CREW_VIEW: CameraView = 'wall';
const DESKTOP_QUERY = '(min-width: 900px)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function matches(query: string): boolean {
  return typeof matchMedia === 'function' && matchMedia(query).matches;
}

function currentScreen(): Screen {
  return matches(DESKTOP_QUERY) ? 'desktop' : 'phone';
}

export class StationController {
  readonly views: ViewFramer = { frame: (view, animate) => this.frame(view, animate) };
  private readonly dependencies: StationControllerDependencies;
  private readonly labelPlaces = new LabelPlaces();
  private assembly: Assembly | null = null;
  private state: AssemblyState | null = null;
  private view: CameraView = 'station';
  private glide: Glide | null = null;
  private hasArrived = true;
  private readonly arrived = new Set<DetailId>();
  private loads: readonly PatientLoad<DetailBuilder>[] = [];
  private cancelLoads: () => void = () => {};
  private generation = 0;

  constructor(dependencies: StationControllerDependencies) {
    this.dependencies = dependencies;
    dependencies.rig.controls.addEventListener('start', this.stopGlide);
  }

  async build(state: AssemblyState): Promise<void> {
    const { scene, materials, rig, viewport, lighting, invalidate } = this.dependencies;
    this.clear();
    const { generation } = this;
    await yieldToMain();
    if (generation !== this.generation) return;
    const resources = {
      materials,
      sun: lighting.key,
      renderer: viewport.renderer,
      camera: rig.camera,
      software: viewport.quality.software,
      invalidate,
    };
    const assembly = await runPaced(createAssembly(resources, state));
    if (generation !== this.generation) {
      assembly.dispose();
      return;
    }
    this.assembly = assembly;
    this.setState(state);
    scene.add(assembly.root, this.labelPlaces.root);
    assembly.compileDetailsWith((object) =>
      viewport.renderer.compileAsync(object, rig.camera, scene),
    );
    rig.setBounds(assembly.region('station'), NO_FLOOR);
    this.attachLabels();
  }

  setState(state: AssemblyState): void {
    this.state = state;
    this.labelPlaces.setState(state);
    this.assembly?.setState(state);
  }

  update(deltaSeconds: number): boolean {
    const gliding = this.advanceGlide(deltaSeconds);
    this.askForDetails();
    const easing = this.assembly?.update(deltaSeconds, this.shot()) ?? false;
    return easing || gliding;
  }

  labelledParts(): readonly PartId[] {
    if (!this.state || this.isTravelling()) return NO_PARTS;
    return partsInPicture(this.state, this.arrived);
  }

  dispose(): void {
    this.dependencies.rig.controls.removeEventListener('start', this.stopGlide);
    this.clear();
  }

  private clear(): void {
    this.generation += 1;
    this.cancelLoads();
    this.loads.forEach((load) => load.stop());
    this.loads = [];
    this.arrived.clear();
    this.assembly?.dispose();
    this.labelPlaces.root.removeFromParent();
    this.assembly = null;
    this.glide = null;
  }

  private askForDetails(): void {
    if (!this.assembly || this.loads.length > 0) return;
    this.loads = DETAIL_IDS.map(
      (id) => new PatientLoad(DETAIL_FILES[id], (build) => void this.addDetail(id, build)),
    );
    this.cancelLoads = whenIdle(this.askForMissing);
  }

  private readonly askForMissing = (): void => {
    this.loads.forEach((load) => load.ask());
  };

  private async addDetail(id: DetailId, build: DetailBuilder): Promise<void> {
    const { generation } = this;
    await this.assembly?.addDetail(id, build);
    if (generation !== this.generation) return;
    this.arrived.add(id);
    this.attachLabels();
    this.dependencies.invalidate();
  }

  private attachLabels(): void {
    if (!this.assembly) return;
    const { labels } = this.dependencies;
    labels.attach(this.labelPlaces.over(this.assembly.labelAnchors(), this.view));
  }

  private frame(view: CameraView, animate: boolean): void {
    const { rig, invalidate } = this.dependencies;
    const to = viewPose(view, currentScreen(), rig.framing());
    this.view = view;
    this.attachLabels();
    this.askForMissing();
    this.glide = null;
    this.hasArrived = !animate || !this.canGlide();
    if (!this.hasArrived) {
      this.glide = { path: glidePath(this.currentPose(), to), elapsed: 0 };
    } else {
      rig.jumpTo(to);
    }
    invalidate();
  }

  private canGlide(): boolean {
    const drawsTooFewFrames = this.dependencies.viewport.quality.software;
    return !matches(REDUCED_MOTION_QUERY) && !drawsTooFewFrames;
  }

  private advanceGlide(deltaSeconds: number): boolean {
    if (!this.glide) return false;
    const { path } = this.glide;
    const elapsed = this.glide.elapsed + deltaSeconds;
    this.dependencies.rig.jumpTo(path(smoothstep(elapsed / GLIDE_SECONDS)));
    this.glide = elapsed < GLIDE_SECONDS ? { path, elapsed } : null;
    this.hasArrived = this.glide === null;
    return !this.hasArrived;
  }

  private isTravelling(): boolean {
    return this.glide !== null && this.glide.elapsed < GLIDE_SECONDS * LABELS_RETURN_AT;
  }

  private readonly stopGlide = (): void => {
    this.glide = null;
    this.hasArrived = true;
  };

  private currentPose(): CameraPose {
    const { camera, controls } = this.dependencies.rig;
    return { position: camera.position.clone(), target: controls.target.clone() };
  }

  private shot(): Shot {
    const { camera, controls } = this.dependencies.rig;
    return {
      metresToTarget: camera.position.distanceTo(controls.target),
      hidesRepair: this.hasArrived && this.view === CREW_VIEW,
    };
  }
}
