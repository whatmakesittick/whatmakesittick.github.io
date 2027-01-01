import { Object3D } from 'three';
import { Curtain } from '@core/scene/curtain';
import { NO_SAFE_AREA } from '@core/scene/lens';
import type { ViewportSize } from '@core/scene/lens';
import type { SceneShell } from '@core/scene/shell';
import { whenIdle } from '@core/scene/warmUp';
import { SIGHT_IDS } from '../ids';
import type { AssemblyState, CameraView, SightId } from '../ids';
import { SHRINK_S, beadsAt, diamondOf } from '../model';
import { prefersReducedMotion } from '@core/reducedMotion';
import { CameraGlide } from '@core/scene/cameraGlide';
import type { GlidePose } from '@core/scene/cameraGlide';
import { REACH, areaOf, isSmall, poseOf } from './framing';
import type { ViewPose } from './framing';
import { openTheMarks } from './openMarks';
import type { LightAtTheRim, ShownPicture } from './presentLabels';
import { ReaderHand } from './readerHand';
import { RETRY_MS, WorldShelf, pause } from './worldShelf';
import type { OpenWorld } from './worldShelf';
import { WorldSwitch } from '@core/scene/worldSwitch';

export type EclipseControllerDependencies = Pick<
  SceneShell,
  'scene' | 'materials' | 'textures' | 'labels' | 'rig' | 'viewport' | 'invalidate'
>;

export interface ViewFramer {
  frame(view: CameraView, animate: boolean): void;
}

export const GLIDE_S = { playing: 1.4, asked: 0.5, turning: 1.2, far: SHRINK_S } as const;

const ANY_DISTANCE = { min: 0, max: Infinity } as const;
const LONG_ENOUGH_S = 10;

function untilIdle(): Promise<void> {
  return new Promise((resolve) => whenIdle(resolve));
}

function reportFailure(error: unknown): void {
  console.warn('A part of the eclipse could not be opened yet', error);
}

export class EclipseController {
  readonly views: ViewFramer = { frame: (_view, animate) => this.frameAgain(animate) };
  private readonly dependencies: EclipseControllerDependencies;
  private readonly still = prefersReducedMotion();
  private readonly curtain: Curtain;
  private readonly hand: ReaderHand;
  private readonly anchor = new Object3D();
  private readonly stopSizing: () => void;
  private readonly shelf: WorldShelf;
  private switcher: WorldSwitch<SightId> | null = null;
  private world: OpenWorld | null = null;
  private latest: AssemblyState | null = null;
  private drawnState: AssemblyState | null = null;
  private goal: ViewPose | null = null;
  private glide: CameraGlide | null = null;
  private playing = false;
  private size: ViewportSize = { width: 1, height: 1, safe: NO_SAFE_AREA };
  private framed = false;
  private drawn = false;
  private movedByReader = false;
  private disposed = false;
  private readonly fetching = new Set<SightId>();

  constructor(dependencies: EclipseControllerDependencies) {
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

  async build(state: AssemblyState): Promise<void> {
    await this.shelf.open(state.sight, state);
    const world = this.shelf.get(state.sight);
    if (this.disposed || !world) return;
    this.latest = state;
    this.switcher = new WorldSwitch(state.sight, this.still);
    this.enter(world, state);
  }

  setState(state: AssemblyState, playing: boolean): void {
    if (!this.switcher) return;
    this.latest = state;
    this.playing = playing;
    this.switcher.want(state.sight);
    if (!this.switcher.leaving) this.show(state, true);
  }

  update(deltaSeconds: number): boolean {
    const { switcher, latest } = this;
    if (!switcher || !latest) return false;
    if (!this.drawn) void this.openTheRest();
    this.drawn = true;
    const wanted = this.shelf.get(latest.sight);
    if (!wanted && !this.fetching.has(latest.sight)) void this.fetch(latest.sight, latest);
    if (switcher.advance(deltaSeconds, wanted !== undefined) && wanted) {
      this.enter(wanted, latest);
      this.present(false);
    }
    this.curtain.close(switcher.closed);
    const gliding = this.glide !== null;
    this.advanceGlide(deltaSeconds);
    const easing = this.world?.update(deltaSeconds, this.cameraDistance()) ?? false;
    return easing || gliding || switcher.moving;
  }

  get shown(): ShownPicture | null {
    const { drawnState, switcher, size } = this;
    if (!drawnState || !switcher) return null;
    return {
      state: drawnState,
      small: isSmall(size),
      closed: switcher.closed,
      turned: this.movedByReader,
      light: this.lightAtTheRim(drawnState),
    };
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
    this.framed = false;
  }

  private enter(world: OpenWorld, state: AssemblyState): void {
    const { labels, rig } = this.dependencies;
    if (this.world) this.world.root.visible = false;
    this.world = world;
    world.root.visible = true;
    this.drawnState = state;
    world.show(state);
    world.update(LONG_ENOUGH_S, this.cameraDistance());
    labels.attach(world.labelAnchors());
    openTheMarks(labels);
    this.hand.use(state.view);
    rig.follow(state.sight === 'ground' ? null : this.anchor);
  }

  private show(state: AssemblyState, animate: boolean): void {
    const before = this.drawnState;
    this.drawnState = state;
    this.world?.show(state);
    if (!this.framed) return;
    if (state.view === before?.view) this.keepFramed();
    else this.present(animate, before?.view);
  }

  private aim(): ViewPose | null {
    return this.drawnState && poseOf(this.drawnState, areaOf(this.size));
  }

  private present(animate: boolean, before?: CameraView): void {
    const goal = this.aim();
    if (!goal || !this.drawnState) return;
    const { camera, controls } = this.dependencies.rig;
    const from = { position: camera.position, target: controls.target, zoom: camera.zoom };
    const { view, sight } = this.drawnState;
    this.goal = goal;
    this.framed = true;
    this.movedByReader = false;
    this.hand.use(view);
    this.anchor.position.copy(goal.target);
    const glides = animate && this.drawn && !this.still;
    const pivot = sight === 'ground' ? 'position' : 'target';
    this.glide = glides ? new CameraGlide(from, goal, this.secondsTo(view, before), pivot) : null;
    this.jumpTo(this.glide?.towards(goal, 0) ?? goal);
    if (!glides) this.holdDistance();
  }

  private secondsTo(view: CameraView, before: CameraView | undefined): number {
    if (view === 'far' || before === 'far') return GLIDE_S.far;
    if (before && (view === 'floor' || before === 'floor')) return GLIDE_S.turning;
    return this.playing ? GLIDE_S.playing : GLIDE_S.asked;
  }

  private keepFramed(): void {
    const goal = this.aim();
    if (!goal || this.isThere(goal)) return;
    this.goal = goal;
    this.anchor.position.copy(goal.target);
    if (this.glide) return;
    if (!this.movedByReader) this.jumpTo(goal);
    this.holdDistance();
  }

  private isThere({ position, target }: ViewPose): boolean {
    return (
      this.goal !== null && this.goal.position.equals(position) && this.goal.target.equals(target)
    );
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
    if (this.glide || this.switcher?.leaving) return;
    this.present(animate);
  }

  private fitAgain(size: ViewportSize): void {
    const reshaped = isSmall(size) !== isSmall(this.size);
    this.size = size;
    if (!this.framed) return;
    if (this.glide) this.goal = this.aim();
    else if (reshaped || !this.movedByReader) this.present(!reshaped);
    else this.holdDistance();
  }

  private readonly leaveToReader = (): void => {
    this.movedByReader = true;
    if (!this.glide) return;
    this.glide = null;
    this.holdDistance();
  };

  private lightAtTheRim({ view, sun }: AssemblyState): LightAtTheRim {
    const { rim } = this.shelf;
    if (!rim || !sun || view === 'disc') return null;
    const beads = beadsAt(rim, sun.look, sun.zenithAngle);
    if (diamondOf(beads)) return 'diamond';
    return beads.length > 0 ? 'bead' : null;
  }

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
      if (sight === 'space') await this.dressSpace();
    }
    while (!this.shelf.dressed && !this.disposed) {
      await pause(RETRY_MS);
      await this.dressSpace();
    }
  }

  private async dressSpace(): Promise<void> {
    await this.shelf.dress().catch(reportFailure);
    const space = this.shelf.get('space');
    if (!this.shelf.dressed || !space || this.disposed) return;
    this.dependencies.invalidate();
    await this.compile(space).catch(reportFailure);
  }

  private async hang(world: OpenWorld): Promise<void> {
    this.dependencies.scene.add(world.root);
    if (this.world) await this.compile(world);
  }

  private async compile(world: OpenWorld): Promise<void> {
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
