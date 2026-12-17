import './style.css';
import { defineExplainer } from '@core/explainer';
import { SCENE_OPTIONS, mountAirTaxiScene } from './scene';
import { PART_INFO } from './scene/partInfo';
import { PRESETS, createAirTaxiStore } from './state';
import type { AirTaxiStoreState } from './state';
import { AIR_TAXI_TIMELINE } from './timeline';
import {
  AIR_TAXI_CHOICES,
  AIR_TAXI_READOUTS,
  CHAPTER_ACTIONS,
  VIEW_TOGGLES,
  mountAirTaxiGauge,
  mountAirTaxiUi,
} from './ui';

export default defineExplainer<AirTaxiStoreState>({
  timeline: AIR_TAXI_TIMELINE,
  presets: PRESETS,
  parts: PART_INFO,
  createStore: () => createAirTaxiStore(),
  dock: { choices: AIR_TAXI_CHOICES, toggles: VIEW_TOGGLES },
  readouts: AIR_TAXI_READOUTS,
  actions: CHAPTER_ACTIONS,
  scene: SCENE_OPTIONS,
  mountScene: mountAirTaxiScene,
  mountGauge: mountAirTaxiGauge,
  mountUi: mountAirTaxiUi,
});
