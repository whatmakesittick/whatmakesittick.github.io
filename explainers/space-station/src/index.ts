import './style.css';
import { defineExplainer } from '@core/explainer';
import { SCENE_OPTIONS, mountStationScene } from './scene';
import { PART_INFO } from './scene/partInfo';
import { PRESETS, createStationStore } from './state';
import type { StationStoreState } from './state';
import { STATION_TIMELINE } from './timeline';
import {
  CHAPTER_ACTIONS,
  STATION_CHOICES,
  STATION_READOUTS,
  VIEW_TOGGLES,
  mountStationUi,
} from './ui';

export default defineExplainer<StationStoreState>({
  timeline: STATION_TIMELINE,
  presets: PRESETS,
  parts: PART_INFO,
  createStore: createStationStore,
  dock: { choices: STATION_CHOICES, toggles: VIEW_TOGGLES },
  readouts: STATION_READOUTS,
  actions: CHAPTER_ACTIONS,
  scene: SCENE_OPTIONS,
  mountScene: mountStationScene,
  mountUi: mountStationUi,
});
