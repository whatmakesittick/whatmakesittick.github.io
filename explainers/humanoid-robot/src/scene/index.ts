import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneShell } from '@core/scene/shell';
import type { HumanoidRobotStore } from '../state';
import { bindStore } from './bindings';
import { HumanoidRobotController } from './controller';
import { humanoidRobotLight } from './lighting';
import { LABEL_PRIORITY } from './partInfo';

export { SCENE_OPTIONS } from './sceneOptions';

export async function mountHumanoidRobotScene(
  shell: SceneShell,
  store: HumanoidRobotStore,
): Promise<() => void> {
  const restoreLight = humanoidRobotLight(shell.lighting);
  const robot = new HumanoidRobotController(shell);
  const removeFrame = shell.onFrame((deltaSeconds) => robot.update(deltaSeconds));
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const release = () => {
    removeFrame();
    labelVisibility.dispose();
    robot.dispose();
    restoreLight();
  };
  try {
    const unbind = await bindStore(store, { ...shell, robot, labelVisibility });
    await yieldToMain();
    return () => {
      unbind();
      release();
    };
  } catch (error) {
    release();
    throw error;
  }
}
