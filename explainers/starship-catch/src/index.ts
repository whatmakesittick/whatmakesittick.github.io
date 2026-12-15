import './style.css';
import { defineExplainer } from '@core/explainer';
import { SCENE_OPTIONS, mountStarshipCatchScene } from './scene';
import { PART_INFO } from './scene/partInfo';
import { PRESETS, createStarshipCatchStore } from './state';
import type { StarshipCatchStoreState } from './state';
import { STARSHIP_CATCH_TIMELINE } from './timeline';
import {
  CHAPTER_ACTIONS,
  STARSHIP_CATCH_CHOICES,
  STARSHIP_CATCH_READOUTS,
  VIEW_TOGGLES,
  mountStarshipCatchGauge,
  mountStarshipCatchUi,
} from './ui';

export default defineExplainer<StarshipCatchStoreState>({
  timeline: STARSHIP_CATCH_TIMELINE,
  presets: PRESETS,
  parts: PART_INFO,
  createStore: () => createStarshipCatchStore(),
  dock: { choices: STARSHIP_CATCH_CHOICES, toggles: VIEW_TOGGLES },
  readouts: STARSHIP_CATCH_READOUTS,
  actions: CHAPTER_ACTIONS,
  scene: SCENE_OPTIONS,
  mountScene: mountStarshipCatchScene,
  mountGauge: mountStarshipCatchGauge,
  mountUi: mountStarshipCatchUi,
});
