import './style.css';
import { defineExplainer } from '@core/explainer';
import { SCENE_OPTIONS, mountHoverboardScene } from './scene';
import { PART_INFO } from './scene/partInfo';
import { PRESETS, createHoverboardStore } from './state';
import type { HoverboardStoreState } from './state';
import { HOVERBOARD_TIMELINE } from './timeline';
import {
  CHAPTER_ACTIONS,
  HOVERBOARD_CHOICES,
  HOVERBOARD_READOUTS,
  VIEW_TOGGLES,
  mountHoverboardGauge,
  mountHoverboardUi,
} from './ui';

export default defineExplainer<HoverboardStoreState>({
  timeline: HOVERBOARD_TIMELINE,
  presets: PRESETS,
  parts: PART_INFO,
  createStore: () => createHoverboardStore(),
  dock: { choices: HOVERBOARD_CHOICES, toggles: VIEW_TOGGLES },
  readouts: HOVERBOARD_READOUTS,
  actions: CHAPTER_ACTIONS,
  scene: SCENE_OPTIONS,
  mountScene: mountHoverboardScene,
  mountGauge: mountHoverboardGauge,
  mountUi: mountHoverboardUi,
});
