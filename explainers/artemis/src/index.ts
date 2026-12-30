import './style.css';
import { defineExplainer } from '@core/explainer';
import type { Timeline } from '@core/explainer';
import type { Run } from './ids';
import { FLIGHT } from './model';
import { SCENE_OPTIONS, mountArtemisScene } from './scene';
import { PART_INFO } from './scene/partInfo';
import { PRESETS, createArtemisStore, liveRun } from './state';
import type { ArtemisStore, ArtemisStoreState } from './state';
import { createArtemisTimeline } from './timeline';
import {
  ARTEMIS_CHOICES,
  ARTEMIS_READOUTS,
  CHAPTER_ACTIONS,
  VIEW_TOGGLES,
  mountArtemisUi,
  mountGauge,
} from './ui';

interface BoundArtemis {
  timeline: Timeline;
  createStore(): ArtemisStore;
}

function bindTimelineToStore(): BoundArtemis {
  let getRun: () => Run = () => FLIGHT;
  const timeline = createArtemisTimeline(() => getRun());
  const createStore = () => {
    const store = createArtemisStore({}, timeline);
    getRun = () => liveRun(store.getState());
    return store;
  };
  return { timeline, createStore };
}

const artemis = bindTimelineToStore();

export default defineExplainer<ArtemisStoreState>({
  timeline: artemis.timeline,
  presets: PRESETS,
  parts: PART_INFO,
  createStore: artemis.createStore,
  dock: { choices: ARTEMIS_CHOICES, toggles: VIEW_TOGGLES },
  readouts: ARTEMIS_READOUTS,
  actions: CHAPTER_ACTIONS,
  scene: SCENE_OPTIONS,
  mountScene: mountArtemisScene,
  mountGauge,
  mountUi: mountArtemisUi,
});
