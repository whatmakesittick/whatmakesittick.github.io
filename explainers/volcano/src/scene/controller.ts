import { Object3D } from 'three';
import { clamp, toRadians } from '@core/math';
import type { CameraPose } from '@core/scene/frameBox';
import { NO_SAFE_AREA } from '@core/scene/lens';
import type { ViewportSize } from '@core/scene/lens';
import { runPaced, yieldToMain } from '@core/scene/pacing';
import type { SceneShell } from '@core/scene/shell';
import { whenIdle } from '@core/scene/warmUp';
import type { AreaShape, AssemblyState, CameraView } from '../ids';
import { BLOCK, CAMERA, CUT_Z, followsPipe } from '../model';
import { prefersReducedMotion } from '../reducedMotion';
import type { Assembly } from './assembly';
import { CameraGlide } from './cameraGlide';
import { SHOTS, areaShape, viewPose, watchesTheGround } from './cameraViews';
import { loadPictures } from './geometry/pictures';
import type { Pictures } from './geometry/pictures';
import { loadSummit } from './geometry/summitGround';
import type { Cover } from './labelRoom';
import { isSmall } from './presentLabels';
import type { ShownPicture } from './presentLabels';
import type { Dial } from './parts/pace';
import { Ride, SEEN_FROM_THE_RIDE } from './ride';
import type { RideReading } from './ride';

export type VolcanoControllerDependencies = Pick<
  SceneShell,
  'scene' | 'materials' | 'textures' | 'labels' | 'rig' | 'viewport' | 'invalidate'
>;

export interface ViewFramer {
  frame(view: CameraView, animate: boolean): void;
}

export const GLIDE_S = { playing: 1.4, asked: 0.8, far: 1.8, landing: 3.4, cutShort: 0.7 } as const;

const CLOCK_STEP = 0.5;
const RESTORED = 'webglcontextrestored';
const ABOVE_GROUND = 0.15;
const LOWEST_OVER_LAND = Math.sin(toRadians(-12));
const ANY_DISTANCE = { min: 0, max: Infinity } as const;
const FACE_ORBIT = toRadians(CAMERA.orbitDeg);
const LOWEST_AT_THE_FACE = Math.cos(toRadians(100));

function isFar(view: CameraView): boolean {
  return view === 'helens' || view === 'pinatubo';
}

function isReframed(from: AssemblyState, to: AssemblyState): boolean {
  return (
    from.view !== to.view ||
    from.look !== to.look ||
    watchesTheGround(from) !== watchesTheGround(to)
  );
}

type Shown = Pick<AssemblyState, 'view' | 'look'>;

export function glideSeconds(from: Shown, to: Shown, playing: boolean): number {
  if (isFar(from.view) !== isFar(to.view)) return GLIDE_S.far;
  return playing || from.look !== to.look ? GLIDE_S.playing : GLIDE_S.asked;
}

function reportMissingGround(error: unknown): void {
  console.warn('The fine ground of the summit could not be loaded', error);
}

function reportMissingPictures(error: unknown): void {
  console.warn('The pictures of rock, lava and sky could not be loaded', error);
}

export class VolcanoController {
  readonly views: ViewFramer = { frame: (_view, animate) => this.frameAgain(animate) };
  private readonly dependencies: VolcanoControllerDependencies;
  private readonly film: Dial;
  private readonly still = prefersReducedMotion();
  private readonly anchor = new Object3D();
  private readonly removers: readonly (() => void)[];
  private assembly: Assembly | null = null;
  private state: AssemblyState | null = null;
  private goal: CameraPose | null = null;
  private glide: CameraGlide | null = null;
  private ride: Ride | null = null;
  private landing = false;
  private playing = false;
  private shape: AreaShape;
  private size: ViewportSize = { width: 1, height: 1, safe: NO_SAFE_AREA };
  private framed = false;
  private drawn = false;
  private movedByReader = false;
  private cancelIdleWork: () => void = () => {};
  private generation = 0;

  constructor(dependencies: VolcanoControllerDependencies, film: Dial) {
    const { rig, viewport } = dependencies;
    const canvas = viewport.renderer.domElement;
    this.dependencies = dependencies;
    this.film = film;
    this.shape = areaShape(rig.framing());
    this.removers = [
      viewport.onResize((size) => this.fitAgain(size)),
      () => rig.controls.removeEventListener('start', this.leaveToReader),
      () => canvas.removeEventListener(RESTORED, this.drawAnew),
    ];
    canvas.addEventListener(RESTORED, this.drawAnew);
    rig.controls.addEventListener('start', this.leaveToReader);
  }

  async build(state: AssemblyState): Promise<void> {
    const { scene, materials, textures, labels, rig, viewport } = this.dependencies;
    this.clear();
    const { generation } = this;
    const pictures = loadPictures();
    pictures.catch(reportMissingPictures);
    const [{ createAssembly }] = await Promise.all([import('./assembly'), yieldToMain()]);
    if (generation !== this.generation) return;
    const resources = {
      materials,
      textures,
      software: viewport.quality.software,
      small: isSmall(this.size),
      stillness: this.still,
      film: this.film,
    };
    this.ride = this.opensWith(state) ? new Ride() : null;
    const assembly = await runPaced(createAssembly(resources, this.pictured(state)));
    if (generation !== this.generation) {
      assembly.dispose();
      return;
    }
    this.assembly = assembly;
    this.state = state;
    scene.add(assembly.root);
    rig.setBounds(assembly.region('depths', 'wide'), BLOCK.bottom);
    rig.follow(this.anchor);
    labels.attach(assembly.labelAnchors());
    pictures.then(
      (ready) => this.hang(assembly, ready),
      () => undefined,
    );
  }

  setState(state: AssemblyState, playing: boolean): void {
    const before = this.state;
    if (!this.assembly || !before) return;
    const wasPlaying = this.playing;
    this.state = state;
    this.playing = playing;
    const setsOff = state.rides !== before.rides && !this.still;
    if (setsOff) this.ride = new Ride();
    this.assembly.setState(this.pictured(state));
    if (!this.framed) return;
    if (setsOff) this.present(false);
    else if (this.ride) this.rideOn(before, state, wasPlaying);
    else if (isReframed(before, state)) this.present(true, before);
    else this.keepFramed();
  }

  update(deltaSeconds: number): boolean {
    const { assembly } = this;
    if (!assembly) return false;
    if (!this.drawn) this.finishWhenIdle(assembly);
    this.drawn = true;
    const easing = assembly.update(deltaSeconds, this.cameraDistance(), this.playing);
    if (this.state && followsPipe(this.state.view)) this.keepFramed();
    const gliding = this.glide !== null || this.ride !== null;
    this.advanceRide(deltaSeconds);
    this.advanceGlide(deltaSeconds);
    this.stayOutside();
    return easing || gliding;
  }

  get shown(): ShownPicture | null {
    if (!this.state || this.ride || this.landing) return null;
    return { view: this.state.view, small: isSmall(this.size) };
  }

  get riding(): RideReading | null {
    return this.ride?.reading ?? null;
  }

  get covers(): readonly Cover[] {
    return this.assembly?.covers() ?? [];
  }

  dispose(): void {
    this.removers.forEach((remove) => remove());
    this.clear();
  }

  private clear(): void {
    this.generation += 1;
    this.cancelIdleWork();
    this.assembly?.root.removeFromParent();
    this.assembly?.dispose();
    this.assembly = null;
    this.state = null;
    this.goal = null;
    this.glide = null;
    this.ride = null;
    this.landing = false;
    this.framed = false;
    this.drawn = false;
  }

  private finishWhenIdle(assembly: Assembly): void {
    this.cancelIdleWork = whenIdle(() => {
      assembly.warmUp((object) => this.compileHidden(object));
      void this.layFineGround(assembly).catch(reportMissingGround);
    });
  }

  private async layFineGround(assembly: Assembly): Promise<void> {
    const ground = await loadSummit();
    if (this.assembly !== assembly) {
      ground.colours?.close();
      return;
    }
    assembly.layGround(ground);
    this.dependencies.invalidate();
  }

  private hang(assembly: Assembly, pictures: Pictures): void {
    if (this.assembly !== assembly) {
      Object.values(pictures).forEach((picture) => picture.close());
      return;
    }
    assembly.hang(pictures, this.dependencies.viewport.renderer);
    this.dependencies.invalidate();
  }

  private aim(): CameraPose | null {
    const { assembly, state, shape } = this;
    if (!assembly || !state) return null;
    return viewPose(state, assembly.region(state.view, shape), this.dependencies.rig.framing());
  }

  private present(animate: boolean, before?: AssemblyState): void {
    const goal = this.aim();
    if (!goal || !this.state) return;
    this.goal = goal;
    this.framed = true;
    this.movedByReader = false;
    this.anchor.position.copy(goal.target);
    if (this.ride) {
      this.showRide(this.ride);
      return;
    }
    if (animate && this.drawn && !this.still)
      this.glideFrom(before ? glideSeconds(before, this.state, this.playing) : GLIDE_S.asked);
    else this.glide = null;
    this.jumpTo(this.glide?.towards(goal, 0) ?? goal);
    if (!this.glide) this.holdLimits();
  }

  private rideOn(before: AssemblyState, now: AssemblyState, wasPlaying: boolean): void {
    if (isReframed(before, now) || this.isScrubbed(before, now, wasPlaying))
      this.land(GLIDE_S.cutShort);
  }

  private opensWith({ view }: AssemblyState): boolean {
    return !this.still && view === 'depths';
  }

  private pictured(state: AssemblyState): AssemblyState {
    return this.ride ? { ...state, ...SEEN_FROM_THE_RIDE } : state;
  }

  private showRide(ride: Ride): void {
    if (!this.assembly || !this.state) return;
    this.assembly.rush(ride.rush());
    this.jumpTo(ride.pose(this.state.vents.south.fountainM));
  }

  private advanceRide(deltaSeconds: number): void {
    const { ride } = this;
    if (!ride) return;
    ride.advance(deltaSeconds);
    this.showRide(ride);
    if (ride.arrived) this.land(GLIDE_S.landing);
  }

  private land(seconds: number): void {
    const { assembly, state } = this;
    if (!assembly || !state) return;
    this.ride = null;
    this.landing = true;
    assembly.rush(null);
    assembly.setState(state);
    this.goal = this.aim();
    if (this.goal) this.anchor.position.copy(this.goal.target);
    this.glideFrom(seconds);
  }

  private glideFrom(seconds: number): void {
    const { goal, assembly } = this;
    const { camera, controls } = this.dependencies.rig;
    if (!goal || !assembly) return;
    this.glide = new CameraGlide(
      { position: camera.position, target: controls.target },
      seconds,
    ).riseOver(goal, assembly.landAt);
  }

  private isScrubbed(before: AssemblyState, now: AssemblyState, wasPlaying: boolean): boolean {
    return Math.abs(now.unit - before.unit) > CLOCK_STEP || wasPlaying !== this.playing;
  }

  private keepFramed(): void {
    const goal = this.aim();
    if (!goal || this.isThere(goal)) return;
    this.goal = goal;
    this.anchor.position.copy(goal.target);
    if (this.glide || this.ride) return;
    if (!this.movedByReader) this.jumpTo(goal);
    this.holdLimits();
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
    this.landing = false;
    this.holdLimits();
  }

  private jumpTo(pose: CameraPose): void {
    const { rig } = this.dependencies;
    rig.setDistanceLimits(ANY_DISTANCE);
    rig.controls.maxPolarAngle = Math.PI;
    this.turnFreely();
    rig.jumpTo(pose);
  }

  private turnFreely(): void {
    const { controls } = this.dependencies.rig;
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;
  }

  private cameraDistance(): number {
    const { camera, controls } = this.dependencies.rig;
    return camera.position.distanceTo(controls.target);
  }

  private holdLimits(): void {
    const { goal, state } = this;
    if (!goal || !state) return;
    const { rig } = this.dependencies;
    const { least, most } = SHOTS[state.view].reach;
    const wanted = goal.position.distanceTo(goal.target);
    const here = this.cameraDistance();
    rig.setDistanceLimits({
      min: Math.min(least * wanted, here),
      max: Math.max(most * wanted, here),
    });
    if (state.look !== 'cut') return;
    rig.controls.minAzimuthAngle = -FACE_ORBIT;
    rig.controls.maxAzimuthAngle = FACE_ORBIT;
  }

  private stayOutside(): void {
    const { assembly, state } = this;
    if (!assembly || !state) return;
    const { camera, controls } = this.dependencies.rig;
    if (this.glide || this.ride) return;
    const { x, z } = camera.position;
    const lowest = assembly.landAt(x, z, 0) + ABOVE_GROUND;
    const drop = (lowest - controls.target.y) / this.cameraDistance();
    const least = z > CUT_Z && state.look === 'cut' ? LOWEST_AT_THE_FACE : LOWEST_OVER_LAND;
    controls.maxPolarAngle = Math.acos(clamp(Math.max(drop, least), -1, 1));
  }

  private frameAgain(animate: boolean): void {
    if (this.framed && (this.glide || this.ride)) return;
    this.present(animate, this.state ?? undefined);
  }

  private fitAgain(size: ViewportSize): void {
    this.size = size;
    const shape = areaShape(this.dependencies.rig.framing());
    const reshaped = shape !== this.shape;
    this.shape = shape;
    if (!this.framed) return;
    if (this.glide || this.ride) this.goal = this.aim();
    else if (reshaped || !this.movedByReader) this.present(!reshaped, this.state ?? undefined);
    else this.holdLimits();
  }

  private readonly drawAnew = (): void => {
    this.assembly?.redraw(this.dependencies.viewport.renderer);
    this.dependencies.invalidate();
  };

  private readonly leaveToReader = (): void => {
    if (this.ride) {
      this.land(GLIDE_S.cutShort);
      return;
    }
    this.movedByReader = true;
    if (!this.glide) return;
    this.glide = null;
    this.landing = false;
    this.holdLimits();
  };

  private compileHidden(object: Object3D): void {
    const { viewport, rig, scene } = this.dependencies;
    const shown = object.visible;
    object.visible = true;
    void viewport.compile(object, rig.camera, scene);
    object.visible = shown;
  }
}
