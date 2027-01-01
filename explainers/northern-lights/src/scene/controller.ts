import { prefersReducedMotion } from '@core/reducedMotion';
import { CameraGlide } from '@core/scene/cameraGlide';
import type { GlidePose } from '@core/scene/cameraGlide';
import { Curtain } from '@core/scene/curtain';
import { NO_SAFE_AREA } from '@core/scene/lens';
import type { ViewportSize } from '@core/scene/lens';
import type { SceneShell } from '@core/scene/shell';
import { whenIdle } from '@core/scene/warmUp';
import { WorldSwitch } from '@core/scene/worldSwitch';
import { SIGHT_IDS } from '../ids';
import type { AssemblyState, CameraView, SightId } from '../ids';
import { REACH, areaOf, isSmall, poseOf } from './framing';
import type { ViewPose } from './framing';
import { openTheMarks } from './openMarks';
import type { ShownPicture } from './presentLabels';
import { ReaderHand } from './readerHand';
import { RETRY_MS, WorldShelf, pause } from './worldShelf';
import type { World } from './worlds';

export type AuroraControllerDependencies = Pick<
  SceneShell,
  'scene' | 'materials' | 'textures' | 'labels' | 'rig' | 'viewport' | 'invalidate'
>;

export interface ViewFramer {
  frame(view: CameraView, animate: boolean): void;
}

export const GLIDE_S = { view: 1.2, walk: 0.25, turn: 1 } as const;

const ANY_DISTANCE = { min: 0, max: Infinity } as const;
const LONG_ENOUGH_S = 10;

function untilIdle(): Promise<void> {
  return new Promise((resolve) => whenIdle(resolve));
}

function reportFailure(error: unknown): void {
  console.warn('A part of the northern lights could not be opened yet', error);
}

function samePose(one: ViewPose | null, other: ViewPose): boolean {
  return (
    one !== null &&
    one.position.equals(other.position) &&
    one.target.equals(other.target) &&
    one.zoom === other.zoom
  );
}

export class AuroraController {
  readonly views: ViewFramer = { frame: (_view, animate) => this.frameAgain(animate) };
  private readonly dependencies: AuroraControllerDependencies;
  private readonly still = prefersReducedMotion();
  private readonly curtain: Curtain;
  private readonly hand: ReaderHand;
  private readonly stopSizing: () => void;
  private readonly shelf: WorldShelf;
  private readonly fetching = new Set<SightId>();
  private switcher: WorldSwitch<SightId> | null = null;
  private world: World | null = null;
  private latest: AssemblyState | null = null;
  private drawnState: AssemblyState | null = null;
  private goal: ViewPose | null = null;
  private glide: CameraGlide | null = null;
  private size: ViewportSize = { width: 1, height: 1, safe: NO_SAFE_AREA };
  private drawn = false;
  private movedByReader = false;
  private disposed = false;

  constructor(dependencies: AuroraControllerDependencies) {
    const { rig, scene, viewport, materials, textures } = dependencies;
    this.dependencies = dependencies;
    this.curtain = new Curtain(rig.camera);
    scene.add(this.curtain.mesh);
    this.hand = new ReaderHand(rig, viewport.renderer.domElement, this.leaveToReader);
    this.stopSizing = viewport.onResize((size) => this.fitAgain(size));
    const resources = {
      renderer: viewport.renderer,
      materials,
      textures,
      software: viewport.quality.software,
      small: isSmall(this.size),
      stillness: this.still,
    };
    this.shelf = new WorldShelf(resources, (world) => this.hang(world));
  }

  get shown(): ShownPicture | null {
    const { drawnState: state, switcher, size, dependencies } = this;
    if (!state || !switcher) return null;
    const { x, y, z } = dependencies.rig.camera.position;
    return { state, small: isSmall(size), closed: switcher.closed, eye: [x, y, z] };
  }

  async build(state: AssemblyState): Promise<void> {
    await this.shelf.open(state.sight, state);
    const world = this.shelf.get(state.sight);
    if (this.disposed || !world) return;
    this.latest = state;
    this.switcher = new WorldSwitch(state.sight, this.still);
    this.enter(world, state);
  }

  setState(state: AssemblyState): void {
    if (!this.switcher) return;
    this.latest = state;
    if (state.sight === this.drawnState?.sight) this.show(state);
  }

  update(deltaSeconds: number): boolean {
    const { switcher } = this;
    if (!switcher) return false;
    if (!this.drawn) void this.openTheRest();
    this.drawn = true;
    this.changeWorlds(switcher, deltaSeconds);
    this.curtain.close(switcher.closed);
    const gliding = this.glide !== null;
    this.advanceGlide(deltaSeconds);
    const easing = this.world?.update(deltaSeconds, this.cameraDistance()) ?? false;
    return easing || gliding || switcher.moving;
  }

  dispose(): void {
    this.disposed = true;
    this.stopSizing();
    this.hand.dispose();
    this.shelf.dispose();
    this.curtain.dispose();
    this.world = null;
    this.switcher = null;
    this.latest = null;
    this.drawnState = null;
    this.goal = null;
    this.glide = null;
  }

  private changeWorlds(switcher: WorldSwitch<SightId>, deltaSeconds: number): void {
    const { latest, drawnState } = this;
    if (!latest || !drawnState) return;
    const next = this.shelf.get(latest.sight);
    if (!next && !this.fetching.has(latest.sight)) void this.fetch(latest.sight, latest);
    switcher.want(next ? latest.sight : drawnState.sight);
    if (!switcher.advance(deltaSeconds, true) || !next) return;
    this.enter(next, latest);
    this.present(false);
  }

  private enter(world: World, state: AssemblyState): void {
    const { labels } = this.dependencies;
    if (this.world) this.world.root.visible = false;
    this.world = world;
    world.root.visible = true;
    this.drawnState = state;
    world.setState(state);
    world.update(LONG_ENOUGH_S, this.cameraDistance());
    labels.attach(world.labelAnchors());
    openTheMarks(labels);
    this.hand.use(state.sight);
  }

  private show(state: AssemblyState): void {
    const before = this.drawnState;
    this.drawnState = state;
    this.world?.setState(state);
    if (!this.goal || samePose(this.goal, this.aim(state))) return;
    if (state.view !== before?.view) this.present(true);
    else if (this.glide) this.goal = this.aim(state);
    else this.present(true, state.view === 'sky' ? GLIDE_S.walk : GLIDE_S.turn);
  }

  private aim(state: AssemblyState): ViewPose {
    return poseOf(state, areaOf(this.size));
  }

  private present(animate: boolean, seconds: number = GLIDE_S.view): void {
    if (!this.drawnState) return;
    const { camera, controls } = this.dependencies.rig;
    const from = { position: camera.position, target: controls.target, zoom: camera.zoom };
    const goal = this.aim(this.drawnState);
    const glides = animate && this.drawn && !this.still;
    const pivot = this.drawnState.sight === 'ground' ? 'position' : 'target';
    this.goal = goal;
    this.movedByReader = false;
    this.glide = glides ? new CameraGlide(from, goal, seconds, pivot) : null;
    this.jumpTo(this.glide?.towards(goal, 0) ?? goal);
    if (!glides) this.holdDistance();
  }

  private advanceGlide(deltaSeconds: number): void {
    const { glide, goal } = this;
    if (!glide || !goal) return;
    this.jumpTo(glide.towards(goal, deltaSeconds));
    if (!glide.arrived) return;
    this.glide = null;
    this.holdDistance();
  }

  private jumpTo(pose: GlidePose): void {
    const { rig } = this.dependencies;
    this.setLens(pose.zoom);
    rig.setDistanceLimits(ANY_DISTANCE);
    rig.jumpTo(pose);
  }

  private setLens(zoom: number): void {
    const { camera } = this.dependencies.rig;
    const { near, far } = this.goal ?? camera;
    if (camera.zoom === zoom && camera.near === near && camera.far === far) return;
    Object.assign(camera, { zoom, near, far });
    camera.updateProjectionMatrix();
  }

  private cameraDistance(): number {
    const { camera, controls } = this.dependencies.rig;
    return camera.position.distanceTo(controls.target);
  }

  private holdDistance(): void {
    const { goal, drawnState } = this;
    if (!goal || !drawnState) return;
    const { least, most } = REACH[drawnState.view];
    const wanted = goal.position.distanceTo(goal.target);
    const here = this.cameraDistance();
    this.dependencies.rig.setDistanceLimits({
      min: Math.min(least * wanted, here),
      max: Math.max(most * wanted, here),
    });
  }

  private frameAgain(animate: boolean): void {
    if (this.latest?.sight === this.drawnState?.sight && !this.glide) this.present(animate);
  }

  private fitAgain(size: ViewportSize): void {
    const reshaped = isSmall(size) !== isSmall(this.size);
    this.size = size;
    if (!this.goal || !this.drawnState) return;
    if (this.glide) this.goal = this.aim(this.drawnState);
    else if (reshaped || !this.movedByReader) this.present(false);
    else this.holdDistance();
  }

  private readonly leaveToReader = (): void => {
    this.movedByReader = true;
    if (!this.glide) return;
    this.glide = null;
    this.holdDistance();
  };

  private async fetch(sight: SightId, state?: AssemblyState): Promise<void> {
    this.fetching.add(sight);
    await this.shelf.open(sight, state).catch(reportFailure);
    this.fetching.delete(sight);
    if (!this.disposed) this.dependencies.invalidate();
  }

  private async openTheRest(): Promise<void> {
    for (const sight of SIGHT_IDS) {
      await untilIdle();
      if (this.disposed) return;
      await this.fetch(sight);
      if (sight === 'ground') await this.dressTheSky();
    }
    while (!this.shelf.dressed && !this.disposed) {
      await pause(RETRY_MS);
      await this.dressTheSky();
    }
  }

  private async dressTheSky(): Promise<void> {
    await this.shelf.dress().catch(reportFailure);
    const ground = this.shelf.get('ground');
    if (!this.shelf.dressed || !ground || this.disposed) return;
    await this.compile(ground).catch(reportFailure);
    this.dependencies.invalidate();
  }

  private async hang(world: World): Promise<void> {
    this.dependencies.scene.add(world.root);
    if (this.world) await this.compile(world);
  }

  private async compile(world: World): Promise<void> {
    const { viewport, rig, scene } = this.dependencies;
    const { world: current } = this;
    const compiling: Promise<unknown>[] = [];
    world.warmUp((object) => {
      const { visible } = object;
      if (current) current.root.visible = false;
      world.root.visible = true;
      object.visible = true;
      compiling.push(viewport.renderer.compileAsync(object, rig.camera, scene));
      object.visible = visible;
      world.root.visible = false;
      if (current) current.root.visible = true;
    });
    await Promise.all(compiling);
  }
}
