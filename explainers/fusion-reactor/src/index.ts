import './style.css';
import { defineExplainer } from '@core/explainer';
import type { Timeline } from '@core/explainer';
import { SCENE_OPTIONS, mountFusionScene } from './scene';
import { PART_INFO } from './scene/partInfo';
import { PRESETS, createFusionStore } from './state';
import type { FusionStore, FusionStoreState } from './state';
import { DEFAULT_ENDING, createFusionTimeline } from './timeline';
import {
  CHAPTER_ACTIONS,
  FUSION_CHOICES,
  FUSION_READOUTS,
  VIEW_TOGGLES,
  mountFusionUi,
} from './ui';

interface BoundFusion {
  timeline: Timeline;
  createStore(): FusionStore;
}

function bindTimelineToStore(): BoundFusion {
  let getState: () => Pick<FusionStoreState, 'ending'> = () => ({ ending: DEFAULT_ENDING });
  const timeline = createFusionTimeline(() => getState().ending);
  const createStore = () => {
    const store = createFusionStore({}, timeline);
    getState = store.getState;
    return store;
  };
  return { timeline, createStore };
}

const fusion = bindTimelineToStore();

export default defineExplainer<FusionStoreState>({
  timeline: fusion.timeline,
  presets: PRESETS,
  parts: PART_INFO,
  createStore: fusion.createStore,
  dock: { choices: FUSION_CHOICES, toggles: VIEW_TOGGLES },
  readouts: FUSION_READOUTS,
  actions: CHAPTER_ACTIONS,
  scene: SCENE_OPTIONS,
  mountScene: mountFusionScene,
  mountUi: mountFusionUi,
});
