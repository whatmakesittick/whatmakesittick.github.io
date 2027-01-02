import type { Box3, Object3D } from 'three';
import type { EarthData } from '@core/earth/earthData';
import { CameraViews } from '@core/scene/cameraViews';
import { NO_SAFE_AREA } from '@core/scene/lens';
import type { ViewportSize } from '@core/scene/lens';
import { runPaced, yieldToMain } from '@core/scene/pacing';
import type { SceneShell } from '@core/scene/shell';
import { whenIdle } from '@core/scene/warmUp';
import type { AreaShape, AssemblyState, CameraView, RegionId } from '../ids';
import { ORBIT_HEIGHT_KM } from '../model/scale';
import { prefersReducedMotion } from '@core/reducedMotion';
import { createAssembly } from './assembly';
import type { Assembly } from './assembly';
import { SHOTS, areaShape, cameraViews, withLabelRoom } from './cameraViews';
import { HeightGlide } from './heightGlide';
import { isSmall } from './presentLabels';
import { ViewLimits } from './viewLimits';

export type StarlinkControllerDependencies = Pick<
  SceneShell,
  'scene' | 'materials' | 'textures' | 'labels' | 'rig' | 'viewport'
>;

export interface ViewFramer {
  frame(view: CameraView, animate: boolean): void;
}

const LOWEST_FLOOR = -200;

async function loadEarth(): Promise<EarthData> {
  const { earthData } = await import('@core/earth/earth.data');
  return earthData;
}

export class StarlinkController {
  readonly views: ViewFramer = { frame: (_view, animate) => this.present(animate) };
  private readonly dependencies: StarlinkControllerDependencies;
  private readonly still = prefersReducedMotion();
  private readonly cameraViews: CameraViews<CameraView, RegionId>;
  private readonly limits: ViewLimits;
  private readonly removers: readonly (() => void)[];
  private assembly: Assembly | null = null;
  private wanted: CameraView = 'deck';
  private heightKm = ORBIT_HEIGHT_KM;
  private glide: HeightGlide | null = null;
  private shape: AreaShape;
  private size: ViewportSize = { width: 1, height: 1, safe: NO_SAFE_AREA };
  private framed = false;
  private drawn = false;
  private movedByReader = false;
  private cancelWarmUp: () => void = () => {};
  private generation = 0;

  constructor(dependencies: StarlinkControllerDependencies) {
    const { rig, viewport } = dependencies;
    this.dependencies = dependencies;
    this.shape = areaShape(rig.framing());
    const region = (id: RegionId, shape: AreaShape) => this.region(id, shape);
    this.cameraViews = new CameraViews<CameraView, RegionId>(rig, {
      views: cameraViews(region),
      region: (id) => region(id, this.shape),
    });
    this.limits = new ViewLimits(rig);
    this.removers = [
      viewport.onResize((size) => this.fitAgain(size)),
      () => rig.controls.removeEventListener('start', this.leaveToReader),
    ];
    rig.controls.addEventListener('start', this.leaveToReader);
  }

  async build(state: AssemblyState): Promise<void> {
    const { scene, materials, textures, labels, rig, viewport } = this.dependencies;
    this.clear();
    const generation = this.generation;
    const [earth] = await Promise.all([loadEarth(), yieldToMain()]);
    if (generation !== this.generation) return;
    const resources = {
      materials,
      textures,
      software: viewport.quality.software,
      stillness: this.still,
      earth,
    };
    const assembly = await runPaced(createAssembly(resources, state));
    if (generation !== this.generation) {
      assembly.dispose();
      return;
    }
    this.assembly = assembly;
    scene.add(assembly.root);
    rig.setBounds(assembly.region('globe', 'wide'), LOWEST_FLOOR);
    labels.attach(assembly.labelAnchors());
    this.cancelWarmUp = whenIdle(() => assembly.warmUp((object) => this.compileHidden(object)));
  }

  setState(state: AssemblyState): void {
    const turned = state.view !== this.wanted;
    const climbs = state.view === 'ladder' && state.heightKm !== this.heightKm;
    this.wanted = state.view;
    this.heightKm = state.heightKm;
    this.assembly?.setState(state);
    if (!this.framed) return;
    if (turned || (climbs && this.still)) this.present(true);
    else if (climbs) this.startGlide();
  }

  update(deltaSeconds: number): boolean {
    if (!this.assembly) return false;
    this.drawn = true;
    const { camera, controls } = this.dependencies.rig;
    const distance = camera.position.distanceTo(controls.target);
    const moving = this.assembly.update(deltaSeconds, distance);
    const gliding = this.glide !== null;
    this.followHeight(deltaSeconds);
    this.limits.update();
    return moving || gliding;
  }

  get small(): boolean {
    return isSmall(this.size);
  }

  dispose(): void {
    this.removers.forEach((remove) => remove());
    this.clear();
  }

  private clear(): void {
    this.generation += 1;
    this.cancelWarmUp();
    this.assembly?.root.removeFromParent();
    this.assembly?.dispose();
    this.assembly = null;
    this.glide = null;
    this.framed = false;
  }

  private region(id: RegionId, shape: AreaShape): Box3 | null {
    if (!this.assembly) return null;
    const box = this.assembly.region(id, shape);
    return id === 'ladder' ? withLabelRoom(box, this.assembly.drawnHeightKm()) : box;
  }

  private get climbing(): boolean {
    return this.wanted === 'ladder' && this.assembly?.drawnHeightKm() !== this.heightKm;
  }

  private present(animate: boolean): void {
    if (!this.assembly) return;
    const moves = animate && !this.still;
    this.cameraViews.frame(this.wanted, moves);
    this.limits.closeOn(SHOTS[this.wanted]);
    this.framed = true;
    this.movedByReader = false;
    this.glide = null;
    if (moves && this.climbing) this.startGlide();
  }

  private startGlide(): void {
    const { camera, controls } = this.dependencies.rig;
    const goal = this.cameraViews.pose(this.wanted);
    if (!goal) return;
    this.movedByReader = false;
    this.glide = new HeightGlide({ position: camera.position, target: controls.target }, goal);
  }

  private followHeight(deltaSeconds: number): void {
    const goal = this.glide && this.cameraViews.pose(this.wanted);
    if (!this.glide || !goal) return;
    this.dependencies.rig.jumpTo(this.glide.towards(goal, deltaSeconds));
    if (this.glide.arrived && !this.climbing) this.glide = null;
  }

  private fitAgain(size: ViewportSize): void {
    this.size = size;
    const shape = areaShape(this.dependencies.rig.framing());
    const reshaped = shape !== this.shape;
    this.shape = shape;
    if (!this.framed || this.glide || (this.movedByReader && !reshaped)) return;
    this.present(this.drawn && !reshaped);
  }

  private readonly leaveToReader = (): void => {
    this.movedByReader = true;
    this.glide = null;
  };

  private compileHidden(object: Object3D): void {
    const { viewport, rig, scene } = this.dependencies;
    const shown = object.visible;
    object.visible = true;
    void viewport.renderer.compileAsync(object, rig.camera, scene);
    object.visible = shown;
  }
}
