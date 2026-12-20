import { UNDIMMED_GROUP } from '@core/scene/materials';
import { yieldToMain } from '@core/scene/pacing';
import { createLabelVisibility } from '@core/scene/presetBinder';
import type { SceneOptions, SceneShell } from '@core/scene/shell';
import type { PartId } from '../ids';
import type { HumanoidRobotStore } from '../state';
import { THEME } from '../theme';
import { bindStore } from './bindings';
import { HumanoidRobotController } from './controller';
import { LABEL_PRIORITY } from './partInfo';

const CAMERA = {
  near: 0.01,
  far: 80,
  minDistance: 0.12,
  maxDistance: 14,
  maxPolarAngle: 1.75,
  floorMargin: 0.02,
} as const;

const FOG = { near: 12, far: 45 } as const;

const HIGHLIGHT_DIM = { saturation: 0.35, brightness: 0.5, emissive: 0.3 } as const;

const UNDIMMED_PARTS: readonly PartId[] = [
  'groundForce',
  'pressurePoint',
  'centreOfMass',
  'lightStrip',
];

export const SCENE_OPTIONS: SceneOptions = {
  background: THEME.hall,
  fog: { color: THEME.hall, near: FOG.near, far: FOG.far },
  stage: false,
  camera: {
    near: CAMERA.near,
    far: CAMERA.far,
    maxPolarAngle: CAMERA.maxPolarAngle,
    distance: { min: CAMERA.minDistance, max: CAMERA.maxDistance },
    floorMargin: CAMERA.floorMargin,
  },
  gaugeSide: 'right',
  highlight: { dim: HIGHLIGHT_DIM, undimmed: [UNDIMMED_GROUP, ...UNDIMMED_PARTS] },
};

export async function mountHumanoidRobotScene(
  shell: SceneShell,
  store: HumanoidRobotStore,
): Promise<() => void> {
  const robot = new HumanoidRobotController(shell);
  const removeFrame = shell.onFrame((deltaSeconds) => robot.update(deltaSeconds));
  const labelVisibility = createLabelVisibility(shell, LABEL_PRIORITY);
  const release = () => {
    removeFrame();
    labelVisibility.dispose();
    robot.dispose();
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
