import './style.css';
import { defineExplainer } from '@core/explainer';
import type { Timeline } from '@core/explainer';
import { NARRATION } from './narration';
import { SCENE_OPTIONS, mountStarlinkScene } from './scene';
import { PART_INFO } from './scene/partInfo';
import { PRESETS, createStarlinkStore } from './state';
import type { ClockSource, StarlinkStore, StarlinkStoreState } from './state';
import { DEFAULT_CLOCK, createStarlinkTimeline } from './timeline';
import {
  CHAPTER_ACTIONS,
  STARLINK_CHOICES,
  STARLINK_READOUTS,
  VIEW_TOGGLES,
  mountStarlinkUi,
} from './ui';

interface BoundStarlink {
  timeline: Timeline;
  createStore(): StarlinkStore;
}

function bindTimelineToStore(): BoundStarlink {
  let getClock: () => ClockSource = () => DEFAULT_CLOCK;
  const timeline = createStarlinkTimeline(() => getClock());
  const createStore = () => {
    const store = createStarlinkStore({}, timeline);
    getClock = store.getState;
    return store;
  };
  return { timeline, createStore };
}

const starlink = bindTimelineToStore();

export default defineExplainer<StarlinkStoreState>({
  timeline: starlink.timeline,
  presets: PRESETS,
  parts: PART_INFO,
  createStore: starlink.createStore,
  dock: { choices: STARLINK_CHOICES, toggles: VIEW_TOGGLES },
  readouts: STARLINK_READOUTS,
  actions: CHAPTER_ACTIONS,
  narration: NARRATION,
  scene: SCENE_OPTIONS,
  mountScene: mountStarlinkScene,
  mountUi: mountStarlinkUi,
});
