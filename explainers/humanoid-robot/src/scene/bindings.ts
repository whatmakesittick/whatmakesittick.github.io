import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import type { AssemblyState, CameraView } from '../ids';
import { PRESETS, createAssemblyState, writeAssemblyState } from '../state';
import type { AssemblySource, HumanoidRobotStore, HumanoidRobotStoreState, Preset } from '../state';
import type { HumanoidRobotController } from './controller';

export interface SceneTargets extends PresetTargets {
  robot: Pick<HumanoidRobotController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
}

type SceneSource = AssemblySource & Pick<HumanoidRobotStoreState, 'preset'>;

const PRESET_BY_ID: Readonly<Record<string, Preset>> = PRESETS;

function cameraOf({ preset }: SceneSource): CameraView {
  return PRESET_BY_ID[preset].camera;
}

class DoubleBufferedAssemblyState {
  private heldByAssembly: AssemblyState;
  private free: AssemblyState;

  constructor(source: SceneSource) {
    this.heldByAssembly = createAssemblyState(source, cameraOf(source));
    this.free = createAssemblyState(source, cameraOf(source));
  }

  get current(): AssemblyState {
    return this.heldByAssembly;
  }

  handOver(source: SceneSource): AssemblyState {
    const next = writeAssemblyState(this.free, source, cameraOf(source));
    this.free = this.heldByAssembly;
    this.heldByAssembly = next;
    return next;
  }
}

export async function bindStore(
  store: HumanoidRobotStore,
  targets: SceneTargets,
): Promise<() => void> {
  const { robot, labelVisibility } = targets;
  const assemblyState = new DoubleBufferedAssemblyState(store.getState());
  const push = (state: SceneSource) => robot.setState(assemblyState.handOver(state));
  await robot.build(assemblyState.current);
  push(store.getState());
  const unsubscribers = [
    store.subscribe(push),
    bindPresets<HumanoidRobotStoreState, Preset>(targets, store, {
      presets: PRESETS,
      views: robot.views,
      labels: labelVisibility,
      prepare: push,
      onView: (_view, state) => push(state),
    }),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
