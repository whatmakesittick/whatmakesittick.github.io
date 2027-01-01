import './style.css';
import { defineExplainer } from '@core/explainer';
import type { Timeline } from '@core/explainer';
import { OPENING } from './model';
import { SCENE_OPTIONS, mountVolcanoScene } from './scene';
import { PART_INFO } from './scene/partInfo';
import { PRESETS, createVolcanoStore } from './state';
import type { VolcanoStore, VolcanoStoreState } from './state';
import { createVolcanoTimeline } from './timeline';
import type { Picture } from './timeline';
import {
  CHAPTER_ACTIONS,
  VIEW_TOGGLES,
  VOLCANO_CHOICES,
  VOLCANO_READOUTS,
  mountGauge,
  mountVolcanoUi,
} from './ui';

interface BoundVolcano {
  timeline: Timeline;
  createStore(): VolcanoStore;
}

function bindTimelineToStore(): BoundVolcano {
  let getPicture: () => Picture = () => OPENING;
  const timeline = createVolcanoTimeline(() => getPicture());
  const createStore = () => {
    const store = createVolcanoStore({}, timeline);
    const speakOfThisStore = () => {
      getPicture = store.getState;
    };
    speakOfThisStore();
    store.subscribe(speakOfThisStore);
    return store;
  };
  return { timeline, createStore };
}

const volcano = bindTimelineToStore();

export default defineExplainer<VolcanoStoreState>({
  timeline: volcano.timeline,
  presets: PRESETS,
  parts: PART_INFO,
  createStore: volcano.createStore,
  dock: { choices: VOLCANO_CHOICES, toggles: VIEW_TOGGLES },
  readouts: VOLCANO_READOUTS,
  actions: CHAPTER_ACTIONS,
  scene: SCENE_OPTIONS,
  mountScene: mountVolcanoScene,
  mountGauge,
  mountUi: mountVolcanoUi,
});
