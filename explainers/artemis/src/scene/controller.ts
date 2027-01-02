import { Object3D } from 'three';
import type { EarthData } from '@core/earth/earthData';
import { clamp } from '@core/math';
import { Curtain } from '@core/scene/curtain';
import type { CameraPose } from '@core/scene/frameBox';
import { NO_SAFE_AREA } from '@core/scene/lens';
import type { ViewportSize } from '@core/scene/lens';
import { runPaced, yieldToMain } from '@core/scene/pacing';
import type { SceneShell } from '@core/scene/shell';
import { whenIdle } from '@core/scene/warmUp';
import type { AreaShape, AssemblyState, CameraView } from '../ids';
import { prefersReducedMotion } from '@core/reducedMotion';
import type { Assembly } from './assembly';
import { CameraGlide } from './cameraGlide';
import { SHOTS, areaShape, viewPose } from './cameraViews';
import type { MoonData } from '@core/moon/moonData';
import { isSmall } from './presentLabels';
import type { ShownPicture } from './presentLabels';
import { WorldSwitch } from './worldSwitch';

export type ArtemisControllerDependencies = Pick<
  SceneShell,
  'scene' | 'materials' | 'textures' | 'labels' | 'rig' | 'viewport'
>;

export interface ViewFramer {
  frame(view: CameraView, animate: boolean): void;
}

export const GLIDE_S = { playing: 1.4, asked: 0.5 } as const;

const LOWEST_FLOOR = -300;
const ABOVE_GROUND = 1.5;
const ANY_DISTANCE = { min: 0, max: Infinity } as const;

async function loadMaps(): Promise<Readonly<{ earth: EarthData; moon: MoonData }>> {
  const [{ earthData }, { moonData }] = await Promise.all([
    import('@core/earth/earth.data'),
    import('@core/moon/moon.data'),
  ]);
  return { earth: earthData, moon: moonData };
}

export class ArtemisController {
  readonly views: ViewFramer = { frame: (_view, animate) => this.frameAgain(animate) };
  private readonly dependencies: ArtemisControllerDependencies;
  private readonly still = prefersReducedMotion();
  private readonly curtain: Curtain;
  private readonly anchor = new Object3D();
  private readonly removers: readonly (() => void)[];
  private assembly: Assembly | null = null;
  private worlds: WorldSwitch | null = null;
  private latest: AssemblyState | null = null;
  private drawnState: AssemblyState | null = null;
  private goal: CameraPose | null = null;
  private glide: CameraGlide | null = null;
  private glideSeconds: number = GLIDE_S.asked;
  private shape: AreaShape;
  private size: ViewportSize = { width: 1, height: 1, safe: NO_SAFE_AREA };
  private framed = false;
  private drawn = false;
  private movedByReader = false;
  private cancelWarmUp: () => void = () => {};
  private generation = 0;

  constructor(dependencies: ArtemisControllerDependencies) {
    const { rig, scene, viewport } = dependencies;
    this.dependencies = dependencies;
    this.shape = areaShape(rig.framing());
    this.curtain = new Curtain(rig.camera);
    scene.add(this.curtain.mesh);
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
    const [maps, { createAssembly }] = await Promise.all([
      loadMaps(),
      import('./assembly'),
      yieldToMain(),
    ]);
    if (generation !== this.generation) return;
    const resources = {
      materials,
      textures,
      software: viewport.quality.software,
      stillness: this.still,
      ...maps,
    };
    const assembly = await runPaced(createAssembly(resources, state));
    if (generation !== this.generation) {
      assembly.dispose();
      return;
    }
    this.assembly = assembly;
    this.latest = state;
    this.drawnState = state;
    this.worlds = new WorldSwitch(state.view, this.still);
    scene.add(assembly.root);
    rig.setBounds(assembly.region('whole', 'wide'), LOWEST_FLOOR);
    rig.follow(this.anchor);
    labels.attach(assembly.labelAnchors());
    this.cancelWarmUp = whenIdle(() => assembly.warmUp((object) => this.compileHidden(object)));
  }

  setState(state: AssemblyState, playing: boolean): void {
    if (!this.worlds) return;
    this.latest = state;
    this.glideSeconds = playing ? GLIDE_S.playing : GLIDE_S.asked;
    this.worlds.want(state.view);
    if (!this.worlds.leaving) this.show(state, true);
  }

  update(deltaSeconds: number): boolean {
    const { assembly, worlds, latest } = this;
    if (!assembly || !worlds || !latest) return false;
    this.drawn = true;
    if (worlds.advance(deltaSeconds)) this.show(latest, false);
    this.curtain.close(worlds.closed);
    const gliding = this.glide !== null;
    this.advanceGlide(deltaSeconds);
    this.stayAboveGround();
    const easing = assembly.update(deltaSeconds, this.cameraDistance());
    return easing || gliding || worlds.moving;
  }

  get shown(): ShownPicture | null {
    const { drawnState, worlds, size } = this;
    if (!drawnState || !worlds) return null;
    return { state: drawnState, small: isSmall(size), closed: worlds.closed };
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
    this.worlds = null;
    this.latest = null;
    this.drawnState = null;
    this.goal = null;
    this.glide = null;
    this.framed = false;
  }

  private show(state: AssemblyState, animate: boolean): void {
    const turned = state.view !== this.drawnState?.view;
    this.drawnState = state;
    this.assembly?.setState(state);
    if (!this.framed) return;
    if (turned) this.present(animate);
    else this.keepFramed();
  }

  private aim(): CameraPose | null {
    const { assembly, drawnState, shape, size, dependencies } = this;
    if (!assembly || !drawnState) return null;
    const { view, pose } = drawnState;
    const area = { slopes: dependencies.rig.framing(), small: isSmall(size) };
    return viewPose(view, pose, assembly.region(view, shape), area);
  }

  private present(animate: boolean): void {
    const { rig } = this.dependencies;
    const from = { position: rig.camera.position, target: rig.controls.target };
    const goal = this.aim();
    if (!goal) return;
    this.goal = goal;
    this.framed = true;
    this.movedByReader = false;
    this.anchor.position.copy(goal.target);
    const glides = animate && this.drawn && !this.still;
    this.glide = glides ? new CameraGlide(from, goal, this.glideSeconds) : null;
    this.jumpTo(this.glide?.towards(goal, 0) ?? goal);
    if (!glides) this.holdDistance();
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

  private isThere({ position, target }: CameraPose): boolean {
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

  private jumpTo(pose: CameraPose): void {
    const { rig } = this.dependencies;
    rig.setDistanceLimits(ANY_DISTANCE);
    rig.controls.maxPolarAngle = Math.PI;
    rig.jumpTo(pose);
  }

  private cameraDistance(): number {
    const { camera, controls } = this.dependencies.rig;
    return camera.position.distanceTo(controls.target);
  }

  private holdDistance(): void {
    const { goal, drawnState } = this;
    if (!goal || !drawnState) return;
    const { least, most } = SHOTS[drawnState.view].reach;
    const wanted = goal.position.distanceTo(goal.target);
    const here = this.cameraDistance();
    this.dependencies.rig.setDistanceLimits({
      min: Math.min(least * wanted, here),
      max: Math.max(most * wanted, here),
    });
  }

  private stayAboveGround(): void {
    const { drawnState } = this;
    if (!drawnState) return;
    const { controls } = this.dependencies.rig;
    const lowest = drawnState.view === 'path' ? -Infinity : drawnState.pad.groundY + ABOVE_GROUND;
    const drop = (lowest - controls.target.y) / this.cameraDistance();
    controls.maxPolarAngle = Math.acos(clamp(drop, -1, 1));
  }

  private frameAgain(animate: boolean): void {
    if (this.glide || this.worlds?.leaving) return;
    this.present(animate);
  }

  private fitAgain(size: ViewportSize): void {
    this.size = size;
    const shape = areaShape(this.dependencies.rig.framing());
    const reshaped = shape !== this.shape;
    this.shape = shape;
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

  private compileHidden(object: Object3D): void {
    const { viewport, rig, scene } = this.dependencies;
    const shown = object.visible;
    object.visible = true;
    void viewport.renderer.compileAsync(object, rig.camera, scene);
    object.visible = shown;
  }
}
