import './style.css';
import { defineExplainer } from '@core/explainer';
import { SCENE_OPTIONS, mountHumanoidRobotScene } from './scene';
import { PART_INFO } from './scene/partInfo';
import { PRESETS, createHumanoidRobotStore } from './state';
import type { HumanoidRobotStoreState } from './state';
import { HUMANOID_ROBOT_TIMELINE } from './timeline';
import {
  CHAPTER_ACTIONS,
  ROBOT_CHOICES,
  ROBOT_READOUTS,
  VIEW_TOGGLES,
  mountRobotGauge,
  mountRobotUi,
} from './ui';

export default defineExplainer<HumanoidRobotStoreState>({
  timeline: HUMANOID_ROBOT_TIMELINE,
  presets: PRESETS,
  parts: PART_INFO,
  createStore: () => createHumanoidRobotStore(),
  dock: { choices: ROBOT_CHOICES, toggles: VIEW_TOGGLES },
  readouts: ROBOT_READOUTS,
  actions: CHAPTER_ACTIONS,
  scene: SCENE_OPTIONS,
  mountScene: mountHumanoidRobotScene,
  mountGauge: mountRobotGauge,
  mountUi: mountRobotUi,
});
