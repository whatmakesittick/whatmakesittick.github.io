import './style.css';
import { defineExplainer } from '@core/explainer';
import type { Timeline } from '@core/explainer';
import type { Run } from './ids';
import { WORLD_RUN } from './model';
import { SCENE_OPTIONS, mountEclipseScene } from './scene';
import { PART_INFO } from './scene/partInfo';
import { PRESETS, createEclipseStore, liveRun } from './state';
import type { EclipseStore, EclipseStoreState } from './state';
import { createEclipseTimeline } from './timeline';
import {
  CHAPTER_ACTIONS,
  ECLIPSE_CHOICES,
  ECLIPSE_READOUTS,
  VIEW_TOGGLES,
  mountEclipseUi,
  mountGauge,
} from './ui';

interface BoundEclipse {
  timeline: Timeline;
  createStore(): EclipseStore;
}

function bindTimelineToStore(): BoundEclipse {
  let getRun: () => Run = () => WORLD_RUN;
  const timeline = createEclipseTimeline(() => getRun());
  const createStore = () => {
    const store = createEclipseStore({}, timeline);
    getRun = () => liveRun(store.getState());
    return store;
  };
  return { timeline, createStore };
}

const eclipse = bindTimelineToStore();

export default defineExplainer<EclipseStoreState>({
  timeline: eclipse.timeline,
  presets: PRESETS,
  parts: PART_INFO,
  createStore: eclipse.createStore,
  dock: { choices: ECLIPSE_CHOICES, toggles: VIEW_TOGGLES },
  readouts: ECLIPSE_READOUTS,
  actions: CHAPTER_ACTIONS,
  scene: SCENE_OPTIONS,
  mountScene: mountEclipseScene,
  mountGauge,
  mountUi: mountEclipseUi,
});
