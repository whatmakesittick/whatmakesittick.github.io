import './style.css';
import { defineExplainer } from '@core/explainer';
import type { Timeline } from '@core/explainer';
import type { ImfId } from './ids';
import { OPENING } from './model';
import { SCENE_OPTIONS, mountAuroraScene } from './scene';
import { PART_INFO } from './scene/partInfo';
import { PRESETS, createAuroraStore } from './state';
import type { AuroraStore, AuroraStoreState } from './state';
import { createAuroraTimeline } from './timeline';
import {
  AURORA_CHOICES,
  AURORA_READOUTS,
  CHAPTER_ACTIONS,
  VIEW_TOGGLES,
  mountAuroraUi,
  mountGauge,
} from './ui';

interface BoundAurora {
  timeline: Timeline;
  createStore(): AuroraStore;
}

function bindTimelineToStore(): BoundAurora {
  let getImf: () => ImfId = () => OPENING.imf;
  const timeline = createAuroraTimeline(() => getImf());
  const createStore = () => {
    const store = createAuroraStore({}, timeline);
    getImf = () => store.getState().imf;
    return store;
  };
  return { timeline, createStore };
}

const aurora = bindTimelineToStore();

export default defineExplainer<AuroraStoreState>({
  timeline: aurora.timeline,
  presets: PRESETS,
  parts: PART_INFO,
  createStore: aurora.createStore,
  dock: { choices: AURORA_CHOICES, toggles: VIEW_TOGGLES },
  readouts: AURORA_READOUTS,
  actions: CHAPTER_ACTIONS,
  scene: SCENE_OPTIONS,
  mountScene: mountAuroraScene,
  mountGauge,
  mountUi: mountAuroraUi,
});
