import './style.css';
import { defineExplainer } from '@core/explainer';
import { SCENE_OPTIONS, mountWhaleScene } from './scene';
import { PART_INFO } from './scene/partInfo';
import { PRESETS, createWhaleStore } from './state';
import type { WhaleStoreState } from './state';
import { WHALE_TIMELINE } from './timeline';
import {
  BODY_CHOICES,
  CHAPTER_ACTIONS,
  VIEW_TOGGLES,
  WHALE_READOUTS,
  mountWhaleGauge,
  mountWhaleUi,
} from './ui';

export default defineExplainer<WhaleStoreState>({
  timeline: WHALE_TIMELINE,
  presets: PRESETS,
  parts: PART_INFO,
  createStore: () => createWhaleStore(),
  dock: { choices: BODY_CHOICES, toggles: VIEW_TOGGLES },
  readouts: WHALE_READOUTS,
  actions: CHAPTER_ACTIONS,
  scene: SCENE_OPTIONS,
  mountScene: mountWhaleScene,
  mountGauge: mountWhaleGauge,
  mountUi: mountWhaleUi,
});
