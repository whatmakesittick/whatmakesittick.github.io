import './style.css';
import { defineExplainer } from '@core/explainer';
import { SCENE_OPTIONS, mountPipeOrganScene } from './scene';
import { PART_INFO } from './scene/partInfo';
import { PRESETS, createPipeOrganStore } from './state';
import type { PipeOrganStoreState } from './state';
import { PIPE_ORGAN_TIMELINE } from './timeline';
import {
  CHAPTER_ACTIONS,
  ORGAN_CHOICES,
  PIPE_ORGAN_READOUTS,
  VIEW_TOGGLES,
  mountPipeOrganUi,
} from './ui';

export default defineExplainer<PipeOrganStoreState>({
  timeline: PIPE_ORGAN_TIMELINE,
  presets: PRESETS,
  parts: PART_INFO,
  createStore: () => createPipeOrganStore(),
  dock: { choices: ORGAN_CHOICES, toggles: VIEW_TOGGLES },
  readouts: PIPE_ORGAN_READOUTS,
  actions: CHAPTER_ACTIONS,
  scene: SCENE_OPTIONS,
  mountScene: mountPipeOrganScene,
  mountUi: mountPipeOrganUi,
});
