import type { Object3D } from 'three';
import { CameraViews } from '@core/scene/cameraViews';
import { CAMERA_TWEEN_SECONDS } from '@core/scene/constants';
import { runPaced, yieldToMain } from '@core/scene/pacing';
import { regionFromSpec } from '@core/scene/regions';
import type { SceneShell } from '@core/scene/shell';
import { whenIdle } from '@core/scene/warmUp';
import type { AssemblyState, CameraView, FitReading, LabelSet, RegionId } from '../ids';
import { FIXTURE, FOOTFALLS } from '../model/layout';
import { FIT_KEYS, HEEL_STRIKES } from '../model/phases';
import { createAssembly } from './assembly';
import type { Assembly } from './assembly';
import { CAMERA_SHOTS, MAX_POLAR_ANGLE, cameraViews, polarLimit } from './cameraViews';
import { useViewSides } from './partInfo';

export type HumanoidRobotControllerDependencies = Pick<
  SceneShell,
  'scene' | 'materials' | 'textures' | 'labels' | 'rig' | 'viewport' | 'invalidate'
>;

export interface ViewFramer {
  frame(view: CameraView, animate: boolean, variant?: string): void;
}

const MS_PER_SECOND = 1000;
const CUT_BEYOND_VIEW_DISTANCES = 0.5;
const CUT_BEYOND_M = 6;
const BOUNDS_PAD_M = 0.5;
const HALF = 0.5;
export const STORY_VARIANT = 'story';
const PAIR_VARIANT = 'pair';
const PAIR_FROM_STRIKE = 3;
const HELD_PLACES: ReadonlySet<FitReading['place']> = new Set(['hand', 'path']);

type Shot = readonly [from: number, view: CameraView, variant?: string];

export const STORY_SHOTS: readonly Shot[] = [
  [0, 'walkFollow'],
  [HEEL_STRIKES[HEEL_STRIKES.length - PAIR_FROM_STRIKE].lands, 'awakening', PAIR_VARIANT],
  [FIT_KEYS.reachStart, 'bayClose'],
  [FIT_KEYS.withdrawn, 'awakening', PAIR_VARIANT],
  [FIT_KEYS.stood, 'awakening'],
];

export function storyShot(phase: number): Shot {
  return STORY_SHOTS.findLast(([from]) => phase >= from) ?? STORY_SHOTS[0];
}

function hallBounds() {
  const behind = Math.min(...FOOTFALLS.map(({ ankle }) => ankle[2])) - BOUNDS_PAD_M;
  const ahead = FIXTURE.postZ + FIXTURE.plateDepth * HALF;
  const side = FIXTURE.plateWidth * HALF;
  return regionFromSpec({ x: [-side, side], y: [0, FIXTURE.postHeight], z: [behind, ahead] });
}

export class HumanoidRobotController {
  readonly views: ViewFramer;
  private readonly dependencies: HumanoidRobotControllerDependencies;
  private readonly cameraViews: CameraViews<CameraView, RegionId>;
  private readonly stopGuard: () => void;
  private assembly: Assembly | null = null;
  private view: CameraView | null = null;
  private variant: string | undefined;
  private dropped = false;
  private story = false;
  private touched = false;
  private labelSet: LabelSet | null = null;
  private framing = false;
  private landingUntil = 0;
  private cancelWarmUp: () => void = () => {};
  private generation = 0;

  constructor(dependencies: HumanoidRobotControllerDependencies) {
    this.dependencies = dependencies;
    this.cameraViews = new CameraViews<CameraView, RegionId>(dependencies.rig, {
      views: cameraViews({
        region: (id) => this.assembly?.region(id) ?? null,
        anchor: (id) => this.assembly?.anchor(id) ?? null,
      }),
      region: (id) => this.assembly?.region(id) ?? null,
      anchor: () => this.followed(),
    });
    this.stopGuard = dependencies.rig.onChange(() => {
      if (!this.framing) this.guardCamera();
    });
    this.views = {
      frame: (view, animate, variant) => {
        this.story = variant === STORY_VARIANT;
        this.touched = false;
        this.frame(view, animate);
      },
    };
    dependencies.rig.controls.addEventListener('start', this.land);
  }

  async build(state: AssemblyState): Promise<void> {
    const { scene, materials, textures, rig, viewport } = this.dependencies;
    this.clear();
    const generation = this.generation;
    await yieldToMain();
    if (generation !== this.generation) return;
    const resources = {
      materials,
      textures,
      camera: rig.camera.position,
      software: viewport.quality.software,
      invalidate: () => this.dependencies.invalidate(),
    };
    const assembly = await runPaced(createAssembly(resources, state));
    if (generation !== this.generation) {
      assembly.dispose();
      return;
    }
    this.assembly = assembly;
    scene.add(assembly.root);
    rig.setBounds(hallBounds(), assembly.floorAt(0, 0));
    this.attachLabels(state.labelSet);
    this.cancelWarmUp = whenIdle(() => assembly.warmUp?.((object) => this.compileHidden(object)));
  }

  setState(state: AssemblyState): void {
    if (!this.assembly) return;
    this.assembly.setState(state);
    if (state.labelSet !== this.labelSet) this.attachLabels(state.labelSet);
    this.direct(state);
  }

  update(deltaSeconds: number): boolean {
    this.guardCamera();
    return this.assembly?.update(deltaSeconds, this.cameraDistance()) ?? false;
  }

  dispose(): void {
    this.dependencies.rig.controls.removeEventListener('start', this.land);
    this.stopGuard();
    this.clear();
  }

  private attachLabels(labelSet: LabelSet): void {
    if (!this.assembly) return;
    this.labelSet = labelSet;
    this.dependencies.labels.attach(this.assembly.labelAnchors());
  }

  private clear(): void {
    this.generation += 1;
    this.cancelWarmUp();
    this.assembly?.root.removeFromParent();
    this.assembly?.dispose();
    this.assembly = null;
    this.labelSet = null;
  }

  private followed(): Object3D | null {
    if (!this.assembly || !this.view) return null;
    return this.assembly.anchor(CAMERA_SHOTS[this.view].anchor);
  }

  private direct(state: AssemblyState): void {
    if (this.touched || !this.view) return;
    const [, view, variant] = this.story ? storyShot(state.phase) : [0, this.view, this.variant];
    const dropped = !HELD_PLACES.has(state.reading.fit.place);
    const regionChanged = view === 'bayClose' && dropped !== this.dropped;
    this.dropped = dropped;
    if (view !== this.view || variant !== this.variant || regionChanged) {
      this.frame(view, true, variant, true);
    }
  }

  private frame(view: CameraView, animate: boolean, variant?: string, glide = false): void {
    this.view = view;
    this.variant = variant;
    useViewSides(view);
    this.framing = true;
    this.dependencies.rig.controls.maxPolarAngle = MAX_POLAR_ANGLE;
    const tween = animate && (glide || !this.farFrom(view));
    this.cameraViews.frame(view, tween, variant);
    this.landingUntil = tween ? performance.now() + CAMERA_TWEEN_SECONDS * MS_PER_SECOND : 0;
    this.framing = false;
    this.guardCamera();
  }

  private readonly land = (): void => {
    this.touched = true;
    this.story = false;
    if (!this.view || performance.now() > this.landingUntil) return;
    this.landingUntil = 0;
    this.framing = true;
    this.cameraViews.frame(this.view, false, this.variant);
    this.framing = false;
  };

  private farFrom(view: CameraView): boolean {
    const pose = this.cameraViews.pose(view, this.variant);
    const { target } = this.dependencies.rig.controls;
    if (!pose) return false;
    const reach = pose.position.distanceTo(pose.target) * CUT_BEYOND_VIEW_DISTANCES;
    return pose.target.distanceTo(target) > Math.min(CUT_BEYOND_M, reach);
  }

  private cameraDistance(): number {
    const { camera, controls } = this.dependencies.rig;
    return camera.position.distanceTo(controls.target);
  }

  private guardCamera(): void {
    const { camera, controls } = this.dependencies.rig;
    const floor = this.assembly?.floorAt(camera.position.x, camera.position.z) ?? 0;
    controls.maxPolarAngle = polarLimit(controls.target.y, this.cameraDistance(), floor);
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
