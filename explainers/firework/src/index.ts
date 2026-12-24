import './style.css';
import { defineExplainer } from '@core/explainer';
import type { Timeline } from '@core/explainer';
import { SCENE_OPTIONS, mountFireworkScene } from './scene';
import { PART_INFO } from './scene/partInfo';
import { PRESETS, createFireworkStore } from './state';
import type { FireworkStore, FireworkStoreState } from './state';
import { DEFAULT_CLOCK, createFireworkTimeline } from './timeline';
import type { ClockChoices } from './timeline';
import {
  CHAPTER_ACTIONS,
  FIREWORK_CHOICES,
  FIREWORK_READOUTS,
  VIEW_TOGGLES,
  mountFireworkUi,
} from './ui';

interface BoundFirework {
  timeline: Timeline;
  createStore(): FireworkStore;
}

function bindTimelineToStore(): BoundFirework {
  let getChoices: () => ClockChoices = () => DEFAULT_CLOCK;
  const timeline = createFireworkTimeline(() => getChoices());
  const createStore = () => {
    const store = createFireworkStore({}, timeline);
    getChoices = store.getState;
    return store;
  };
  return { timeline, createStore };
}

const firework = bindTimelineToStore();

export default defineExplainer<FireworkStoreState>({
  timeline: firework.timeline,
  presets: PRESETS,
  parts: PART_INFO,
  createStore: firework.createStore,
  dock: { choices: FIREWORK_CHOICES, toggles: VIEW_TOGGLES },
  readouts: FIREWORK_READOUTS,
  actions: CHAPTER_ACTIONS,
  scene: SCENE_OPTIONS,
  mountScene: mountFireworkScene,
  mountUi: mountFireworkUi,
});
