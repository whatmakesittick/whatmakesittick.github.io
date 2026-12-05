import { Box3 } from 'three';
import type { Object3D } from 'three';
import { CameraViews } from '@core/scene/cameraViews';
import { runPaced } from '@core/scene/pacing';
import type { SceneShell } from '@core/scene/shell';
import { whenIdle } from '@core/scene/warmUp';
import type { AnchorId, AssemblyState, CameraView } from '../ids';
import { createAssembly } from './assembly';
import type { Assembly } from './assembly';
import { createCameraViews, isHeadView } from './cameraViews';

export type WhaleControllerDependencies = Pick<
  SceneShell,
  'scene' | 'materials' | 'labels' | 'rig' | 'viewport'
>;

export type ViewFramer = Pick<CameraViews<CameraView>, 'frame'>;

const BOUNDS_REGIONS = ['whale', 'water'] as const;
const NO_FLOOR = -Infinity;

export class WhaleController {
  readonly views: ViewFramer;
  private readonly dependencies: WhaleControllerDependencies;
  private readonly cameraViews: CameraViews<CameraView>;
  private assembly: Assembly | null = null;
  private state: AssemblyState | null = null;
  private followed: AnchorId = 'whale';
  private cancelWarmUp: () => void = () => {};
  private generation = 0;

  constructor(dependencies: WhaleControllerDependencies) {
    this.dependencies = dependencies;
    this.cameraViews = new CameraViews<CameraView>(dependencies.rig, {
      views: createCameraViews({
        headingRad: () => this.state?.dive.headingRad ?? 0,
        depthM: () => this.state?.dive.depthM ?? 0,
        box: (id) => this.assembly?.region(id).clone() ?? null,
      }),
      region: () => null,
      anchor: () => this.assembly?.anchor(this.followed) ?? null,
    });
    this.views = {
      frame: (view, animate) => {
        this.followed = isHeadView(view) ? 'head' : 'whale';
        this.cameraViews.frame(view, animate);
      },
    };
  }

  async build(state: AssemblyState): Promise<void> {
    const { scene, materials, labels } = this.dependencies;
    this.dispose();
    const generation = this.generation;
    const assembly = await runPaced(createAssembly({ materials }, state));
    if (generation !== this.generation) {
      assembly.dispose();
      return;
    }
    this.assembly = assembly;
    this.state = state;
    scene.add(assembly.root);
    labels.attach(assembly.labelAnchors());
    this.bound(assembly);
    this.cancelWarmUp = whenIdle(() => assembly.warmUp?.((object) => this.compileHidden(object)));
  }

  setState(state: AssemblyState): void {
    this.state = state;
    this.assembly?.setState(state);
  }

  update(deltaSeconds: number): boolean {
    const { rig } = this.dependencies;
    const cameraDistance = rig.camera.position.distanceTo(rig.controls.target);
    return this.assembly?.update(deltaSeconds, cameraDistance) ?? false;
  }

  dispose(): void {
    this.generation += 1;
    this.cancelWarmUp();
    this.assembly?.root.removeFromParent();
    this.assembly?.dispose();
    this.assembly = null;
  }

  private bound(assembly: Assembly): void {
    const bounds = BOUNDS_REGIONS.reduce((box, id) => box.union(assembly.region(id)), new Box3());
    this.dependencies.rig.setBounds(bounds, NO_FLOOR);
  }

  private compileHidden(object: Object3D): void {
    const { viewport, rig, scene } = this.dependencies;
    const shown = object.visible;
    object.visible = true;
    void viewport.renderer.compileAsync(object, rig.camera, scene);
    object.visible = shown;
  }
}
