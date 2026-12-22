import { DoubleBuffer } from '@core/scene/doubleBuffer';
import { bindPresets } from '@core/scene/presetBinder';
import type { LabelPolicy, PresetTargets } from '@core/scene/presetBinder';
import type { CameraView } from '../ids';
import { PRESETS, createAssemblyState, writeAssemblyState } from '../state';
import type { AssemblySource, HumanoidRobotStore, HumanoidRobotStoreState, Preset } from '../state';
import { STORY_VARIANT } from './controller';
import type { HumanoidRobotController } from './controller';

export interface SceneTargets extends PresetTargets {
  robot: Pick<HumanoidRobotController, 'build' | 'setState' | 'views'>;
  labelVisibility: LabelPolicy;
}

type SceneSource = AssemblySource & Pick<HumanoidRobotStoreState, 'preset'>;

function cameraOf({ preset }: SceneSource): CameraView {
  return PRESETS[preset].camera;
}

export async function bindStore(
  store: HumanoidRobotStore,
  targets: SceneTargets,
): Promise<() => void> {
  const { robot, labelVisibility } = targets;
  const assemblyState = new DoubleBuffer(
    () => createAssemblyState(store.getState(), cameraOf(store.getState())),
    (free, source: SceneSource) => writeAssemblyState(free, source, cameraOf(source)),
  );
  const push = (state: SceneSource) => robot.setState(assemblyState.handOver(state));
  await robot.build(assemblyState.current);
  push(store.getState());
  const unsubscribers = [
    store.subscribe(push),
    bindPresets<HumanoidRobotStoreState, Preset>(targets, store, {
      presets: PRESETS,
      views: robot.views,
      variant: ({ preset }) => (PRESETS[preset].story ? STORY_VARIANT : ''),
      labels: labelVisibility,
      prepare: push,
      onView: (_view, state) => push(state),
    }),
  ];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
