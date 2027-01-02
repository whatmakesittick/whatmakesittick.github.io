import { Vector3 } from 'three';
import type { Object3D } from 'three';
import type { PlaybackState } from '@core/explainer';
import { clamp } from '@core/math';
import { prefersReducedMotion } from '@core/reducedMotion';
import { NO_SAFE_AREA } from '@core/scene/lens';
import type { ViewportSize } from '@core/scene/lens';
import type { Dial } from '@core/scene/pace';
import { runPaced } from '@core/scene/pacing';
import type { SceneShell } from '@core/scene/shell';
import { whenIdle } from '@core/scene/warmUp';
import type { AssemblyState, CameraView, Pose, TornadoInputs } from '../ids';
import { assemblyStateOf } from '../model/assemblyState';
import { glideAt, planGlide } from '../model/glide';
import type { GlidePlan } from '../model/glide';
import { labelsOf } from '../model/marks';
import { minus } from '../model/pose';
import { RIDE_TOTAL_S, ridePose, rideReading } from '../model/ride';
import type { RideReading } from '../model/ride';
import { isOverTheRadar, reachOf, viewPose } from '../model/views';
import type { TornadoFields } from '../state';
import { createAssembly, loadSurroundings } from './assembly';
import type { Assembly } from './assembly';
import { GLIDE_S, closerTo, distanceOf, glideSeconds, isSmall, plus } from './framing';
import { GpuFrames } from './gpuFrames';
import { LabelPins } from './labelPins';
import type { Subject } from './labelRoom';
import { LookAround, turnedOnTheSpot } from './lookAround';
import type { Turn } from './lookAround';
import { OpeningTrial } from './opening';
import { outlineOf } from './outline';
import type { ShownPicture } from './presentLabels';
import { drawnIn, steepestPolar, towardsTheTornado } from './readerRoom';
import { stillAt } from './stills';
import { arrowLines } from './ladderLines';

export type TornadoControllerDependencies = Pick<
  SceneShell,
  'scene' | 'materials' | 'textures' | 'labels' | 'rig' | 'viewport' | 'invalidate'
>;

export type Source = TornadoInputs & Pick<PlaybackState, 'phase'> & Pick<TornadoFields, 'airClock'>;

export interface ViewFramer {
  frame(view: CameraView, animate: boolean): void;
}

interface Glide {
  readonly plan: GlidePlan;
  readonly seconds: number;
  elapsed: number;
}

const RESTORED = 'webglcontextrestored';
const WAITING = 'data-waiting';
const LOOK_EVERY_MS = 12;
const LEAST_OVER_LAND_M = 1;
const ANY_DISTANCE = { min: 0, max: Infinity } as const;
const LENS_REACH = { least: 0.85, most: 2.4 } as const;
const LEAST_DRAW = 1e-3;

const PICTURE_FIELDS = [
  'preset',
  'held',
  'phase',
  'airClock',
  'shearMs',
  'ringM',
  'spreadC',
  'swirl',
  'stand',
  'record',
  'gustKmh',
  'radarKm',
  'signal',
] as const satisfies readonly (keyof Source)[];
const SWITCHES = ['clouds', 'air', 'radar'] as const;

function isOtherPicture(before: Source, now: Source): boolean {
  return (
    PICTURE_FIELDS.some((field) => before[field] !== now[field]) ||
    SWITCHES.some((view) => before.view[view] !== now.view[view])
  );
}

function reportMissingDetail(error: unknown): void {
  console.warn('The fine pictures of the land could not be loaded', error);
}

export class TornadoController {
  readonly views: ViewFramer = { frame: (_view, animate) => this.frameAgain(animate) };
  private readonly dependencies: TornadoControllerDependencies;
  private readonly film: Dial;
  private readonly still = prefersReducedMotion();
  private readonly hand: LookAround;
  private readonly removers: readonly (() => void)[];
  private assembly: Assembly | null = null;
  private pins: LabelPins | null = null;
  private source: Source | null = null;
  private state: AssemblyState | null = null;
  private goal: Pose | null = null;
  private glide: Glide | null = null;
  private opening: OpeningTrial | null = null;
  private ride: number | null = null;
  private size: ViewportSize = { width: 1, height: 1, safe: NO_SAFE_AREA };
  private drawn = false;
  private phaseMoved = false;
  private movedByReader = false;
  private drawnIn = 0;
  private cancelIdleWork: () => void = () => {};
  private nextLook = 0;
  private disposed = false;

  constructor(dependencies: TornadoControllerDependencies, film: Dial) {
    const { rig, viewport } = dependencies;
    const canvas = viewport.renderer.domElement;
    this.dependencies = dependencies;
    this.film = film;
    this.hand = new LookAround(
      rig,
      canvas,
      (turn) => this.lookAside(turn),
      (factor) => this.lookCloser(factor),
    );
    rig.controls.addEventListener('start', this.leaveToReader);
    rig.controls.addEventListener('change', this.keepInRoom);
    canvas.addEventListener(RESTORED, this.drawAnew);
    window.addEventListener('keydown', this.stopRiding);
    this.removers = [
      viewport.onResize((size) => this.fitAgain(size)),
      () => rig.controls.removeEventListener('start', this.leaveToReader),
      () => rig.controls.removeEventListener('change', this.keepInRoom),
      () => canvas.removeEventListener(RESTORED, this.drawAnew),
      () => window.removeEventListener('keydown', this.stopRiding),
      () => this.hand.dispose(),
    ];
  }

  get shown(): ShownPicture | null {
    const { state, glide, opening, ride, size } = this;
    if (!state || glide || opening || ride !== null) return null;
    return { state, small: isSmall(size) };
  }

  get riding(): RideReading | null {
    const { ride, state, assembly } = this;
    if (ride === null || !state || !assembly) return null;
    const pose = this.here();
    const [x, y, z] = pose.position;
    const reading = rideReading(this.rideAt(ride) ?? ride, pose, state);
    return { ...reading, heightM: y - assembly.landAt(x, z) };
  }

  get subject(): Subject {
    const { assembly, state, shown, pins } = this;
    const outline = state ? outlineOf(state) : [];
    const box = outline.length > 0 ? null : (assembly?.cover() ?? null);
    const marked = shown ? labelsOf(shown.state, shown.small) : [];
    const dots = marked.flatMap((part) => pins?.pins.get(part)?.position ?? []);
    return { box, outline, dots, lines: shown ? arrowLines(shown.state) : [] };
  }

  async build(source: Source): Promise<void> {
    const { scene, materials, textures, labels, viewport } = this.dependencies;
    const surroundings = await loadSurroundings();
    if (this.disposed) return;
    const resources = {
      materials,
      textures,
      software: viewport.quality.software,
      small: isSmall(this.size),
      stillness: this.still,
      film: this.film,
    };
    const state = assemblyStateOf(source, source.phase);
    const assembly = await runPaced(createAssembly(resources, surroundings, state));
    if (this.disposed) {
      assembly.dispose();
      return;
    }
    this.assembly = assembly;
    this.source = source;
    this.state = state;
    this.pins = new LabelPins(assembly.labelAnchors());
    scene.add(assembly.root, this.pins.root);
    labels.attach(this.pins.pins);
    await assembly.prepare(viewport.renderer);
    if (this.opensWithRide(source)) this.wait(new OpeningTrial(new GpuFrames(viewport.renderer)));
  }

  setState(source: Source): void {
    const { source: before, state, assembly } = this;
    if (!assembly || !before || !state) return;
    this.source = source;
    if (source.phase !== before.phase) this.phaseMoved = true;
    const setsOff = source.rides !== before.rides;
    const changed = isOtherPicture(before, source);
    if (setsOff || changed) this.wait(null);
    const cutShort = this.ride !== null && changed;
    if (setsOff) this.ride = 0;
    else if (cutShort) this.ride = null;
    const now = this.show();
    if (!this.goal || !now) return;
    if (setsOff) this.present(false);
    else if (cutShort) this.present(true, glideSeconds(now.view, now.view));
    else if (now.view !== state.view) this.present(true, glideSeconds(state.view, now.view));
    else if (isOverTheRadar(now) !== isOverTheRadar(state)) this.present(true, GLIDE_S.near);
    else this.aimAgain();
  }

  update(deltaSeconds: number): boolean {
    const { assembly, source } = this;
    if (!assembly || !source) return false;
    if (!this.drawn) this.finishWhenIdle(assembly);
    this.drawn = true;
    if (this.opening?.isCrowded()) {
      this.drawWhenFree(this.opening);
      return false;
    }
    const moving = this.moveCamera(deltaSeconds);
    if (this.state) this.pins?.follow(this.state, this.dependencies.rig.camera);
    const airMoves = source.airClock === 'moving' || this.phaseMoved;
    this.phaseMoved = false;
    return assembly.update(deltaSeconds, distanceOf(this.here()), airMoves) || moving;
  }

  dispose(): void {
    this.disposed = true;
    this.cancelIdleWork();
    window.clearTimeout(this.nextLook);
    this.removers.forEach((remove) => remove());
    this.wait(null);
    this.assembly?.root.removeFromParent();
    this.assembly?.dispose();
    this.pins?.root.removeFromParent();
    this.assembly = null;
    this.pins = null;
    this.source = null;
    this.state = null;
    this.goal = null;
    this.glide = null;
    this.ride = null;
  }

  private opensWithRide({ preset, rides, airClock }: Source): boolean {
    const { software } = this.dependencies.viewport.quality;
    const isFree = !this.still && !software && airClock === 'moving';
    return isFree && preset === 'storm' && rides === 0;
  }

  private wait(opening: OpeningTrial | null): void {
    this.opening?.dispose();
    this.opening = opening;
    this.dependencies.viewport.element.toggleAttribute(WAITING, opening !== null);
  }

  private show(): AssemblyState | null {
    const { assembly, source } = this;
    if (!assembly || !source) return null;
    const ride = this.ride === null ? null : this.rideAt(this.ride);
    this.state = assemblyStateOf(source, source.phase, ride);
    assembly.setState(this.state);
    return this.state;
  }

  private aim(): Pose | null {
    const { assembly, state } = this;
    return assembly && state && viewPose(state, this.dependencies.rig.framing(), assembly.landAt);
  }

  private here(): Pose {
    const { camera, controls } = this.dependencies.rig;
    const { position, zoom } = camera;
    const { target } = controls;
    return {
      position: [position.x, position.y, position.z],
      target: [target.x, target.y, target.z],
      zoom,
    };
  }

  private present(animate: boolean, seconds: number = GLIDE_S.back): void {
    const { assembly } = this;
    const goal = this.aim();
    if (!goal || !assembly) return;
    this.goal = goal;
    this.movedByReader = false;
    this.drawnIn = 0;
    this.hand.use(false);
    this.glide = null;
    if (this.opening || this.ride !== null) this.placeOnRide(this.ride ?? 0);
    else if (animate && this.drawn && !this.still)
      this.glide = {
        plan: planGlide(this.here(), goal, assembly.landAt),
        seconds,
        elapsed: 0,
      };
    else this.settle();
  }

  private aimAgain(): void {
    const { goal: before } = this;
    const goal = this.aim();
    if (!goal || !before) return;
    this.goal = goal;
    if (this.glide || this.opening || this.ride !== null) return;
    if (this.movedByReader) this.carryReader(before, goal);
    else if (this.still) this.settle();
  }

  private carryReader(before: Pose, goal: Pose): void {
    if (this.state?.view !== 'inside') return;
    const moved = minus(goal.position, before.position);
    const { position, target, zoom } = this.here();
    this.place({ position: plus(position, moved), target: plus(target, moved), zoom });
  }

  private moveCamera(deltaSeconds: number): boolean {
    if (this.opening) this.tryOpening(this.opening);
    else if (this.ride !== null) this.advanceRide(this.ride + deltaSeconds);
    else if (this.glide) this.advanceGlide(this.glide, deltaSeconds);
    else return this.follow(deltaSeconds);
    return true;
  }

  private drawWhenFree(opening: OpeningTrial): void {
    window.clearTimeout(this.nextLook);
    this.nextLook = window.setTimeout(() => {
      if (this.opening !== opening) return;
      if (opening.isCrowded()) this.drawWhenFree(opening);
      else this.dependencies.invalidate();
    }, LOOK_EVERY_MS);
  }

  private tryOpening(opening: OpeningTrial): void {
    const verdict = opening.frame();
    if (verdict === 'waiting') return;
    if (verdict === 'smooth') this.ride = 0;
    this.wait(null);
    this.show();
    this.present(false);
  }

  private advanceRide(seconds: number): void {
    const arrived = this.rideAt(seconds) === null;
    this.ride = arrived ? null : seconds;
    this.show();
    if (arrived) this.settle();
    else this.placeOnRide(seconds);
  }

  private rideAt(seconds: number): number | null {
    if (this.still) return stillAt(seconds);
    return seconds >= RIDE_TOTAL_S ? null : seconds;
  }

  private placeOnRide(seconds: number): void {
    const { assembly, state, goal } = this;
    const at = this.rideAt(seconds);
    if (assembly && state && goal && at !== null)
      this.place(ridePose(at, state, goal, assembly.landAt));
  }

  private advanceGlide(glide: Glide, deltaSeconds: number): void {
    const { goal } = this;
    if (!goal) return;
    glide.elapsed += deltaSeconds;
    if (glide.elapsed >= glide.seconds) {
      this.glide = null;
      this.settle();
      return;
    }
    this.place(glideAt(glide.plan, goal, glide.elapsed / glide.seconds));
  }

  private follow(deltaSeconds: number): boolean {
    const { goal, movedByReader } = this;
    if (!goal || movedByReader) return false;
    const pose = closerTo(goal, this.here(), deltaSeconds);
    if (pose !== goal) {
      this.place(pose);
      return true;
    }
    if (distanceOf(this.here()) !== distanceOf(goal)) this.settle();
    return false;
  }

  private settle(): void {
    const { goal, state } = this;
    if (!goal || !state) return;
    this.place(goal);
    this.hand.use(state.view === 'inside');
    this.holdDistance();
  }

  private place({ position, target, zoom }: Pose): void {
    const { rig } = this.dependencies;
    if (rig.camera.zoom !== zoom) {
      rig.camera.zoom = zoom;
      rig.camera.updateProjectionMatrix();
    }
    rig.setDistanceLimits(ANY_DISTANCE);
    rig.controls.minPolarAngle = 0;
    rig.jumpTo({ position: new Vector3(...position), target: new Vector3(...target) });
  }

  private holdDistance(): void {
    const { goal, state } = this;
    if (!goal || !state) return;
    const { least, most } = reachOf(state.view);
    const [wanted, now] = [distanceOf(goal), distanceOf(this.here())];
    this.dependencies.rig.setDistanceLimits({
      min: Math.min(least * wanted, now),
      max: Math.max(most * wanted, now),
    });
    this.keepBelowTheCloud(state);
  }

  private keepBelowTheCloud(state: AssemblyState): void {
    const { controls } = this.dependencies.rig;
    controls.minPolarAngle = steepestPolar(state, this.here());
  }

  private frameAgain(animate: boolean): void {
    if (this.goal && (this.glide || this.opening)) return;
    if (this.ride !== null && this.goal) this.stopRiding();
    else this.present(animate);
  }

  private fitAgain(size: ViewportSize): void {
    const reshaped = isSmall(size) !== isSmall(this.size);
    this.size = size;
    if (!this.goal) return;
    this.goal = this.aim();
    if (this.glide || this.ride !== null) return;
    if (this.opening || reshaped || !this.movedByReader) this.present(false);
    else this.holdDistance();
  }

  private lookAside(turn: Turn): void {
    this.movedByReader = true;
    this.place(turnedOnTheSpot(this.here(), turn));
  }

  private lookCloser(factor: number): void {
    const { goal } = this;
    if (!goal) return;
    this.movedByReader = true;
    const here = this.here();
    const { least, most } = LENS_REACH;
    this.place({ ...here, zoom: clamp(here.zoom * factor, goal.zoom * least, goal.zoom * most) });
  }

  private readonly stopRiding = (): void => {
    if (this.ride === null) return;
    this.ride = null;
    this.show();
    this.present(true);
  };

  private readonly leaveToReader = (): void => {
    if (this.ride !== null) {
      this.stopRiding();
      return;
    }
    if (this.glide && this.state?.view === 'inside') return;
    this.glide = null;
    this.movedByReader = true;
    this.holdDistance();
  };

  private readonly keepInRoom = (): void => {
    const { assembly, state, goal, glide, ride } = this;
    if (!assembly || !state || !goal || glide || ride !== null || !this.movedByReader) return;
    const { camera, controls } = this.dependencies.rig;
    this.keepBelowTheCloud(state);
    this.drawIn(state, goal);
    const { x, y, z } = camera.position;
    const lowest = assembly.landAt(x, z) + LEAST_OVER_LAND_M;
    if (y >= lowest) return;
    camera.position.y = lowest;
    camera.lookAt(controls.target);
  };

  private drawIn(state: AssemblyState, goal: Pose): void {
    const share = drawnIn(state, goal, this.here());
    const step = share - this.drawnIn;
    if (Math.abs(step) < LEAST_DRAW) return;
    this.drawnIn = share;
    const shift = new Vector3(...towardsTheTornado(state, goal)).multiplyScalar(step);
    this.dependencies.rig.controls.target.add(shift);
  }

  private readonly drawAnew = (): void => {
    this.assembly?.redraw(this.dependencies.viewport.renderer);
    this.dependencies.invalidate();
  };

  private finishWhenIdle(assembly: Assembly): void {
    const { viewport, invalidate } = this.dependencies;
    const furnish = async () => {
      await assembly.furnish(viewport.renderer).catch(reportMissingDetail);
      this.opening?.furnished();
      if (!this.disposed) invalidate();
    };
    if (this.opening) void furnish();
    this.cancelIdleWork = whenIdle(() => {
      if (!this.opening) void furnish();
      assembly.warmUp((object) => this.compileHidden(object));
    });
  }

  private compileHidden(object: Object3D): void {
    const { viewport, rig, scene } = this.dependencies;
    const { visible } = object;
    object.visible = true;
    void viewport.compile(object, rig.camera, scene);
    object.visible = visible;
  }
}
