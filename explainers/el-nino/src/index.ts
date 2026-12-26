import './style.css';
import { defineExplainer } from '@core/explainer';
import type { Timeline } from '@core/explainer';
import type { OceanChoices } from './ids';
import { SCENE_OPTIONS, mountElNinoScene } from './scene';
import { PART_INFO } from './scene/partInfo';
import { PRESETS, createElNinoStore } from './state';
import type { ElNinoStore, ElNinoStoreState } from './state';
import { DEFAULT_CHOICES, createElNinoTimeline } from './timeline';
import {
  CHAPTER_ACTIONS,
  EL_NINO_CHOICES,
  EL_NINO_READOUTS,
  VIEW_TOGGLES,
  mountElNinoUi,
} from './ui';

interface BoundElNino {
  timeline: Timeline;
  createStore(): ElNinoStore;
}

function bindTimelineToStore(): BoundElNino {
  let getChoices: () => OceanChoices = () => DEFAULT_CHOICES;
  const timeline = createElNinoTimeline(() => getChoices());
  const createStore = () => {
    const store = createElNinoStore({}, timeline);
    getChoices = store.getState;
    return store;
  };
  return { timeline, createStore };
}

const elNino = bindTimelineToStore();

export default defineExplainer<ElNinoStoreState>({
  timeline: elNino.timeline,
  presets: PRESETS,
  parts: PART_INFO,
  createStore: elNino.createStore,
  dock: { choices: EL_NINO_CHOICES, toggles: VIEW_TOGGLES },
  readouts: EL_NINO_READOUTS,
  actions: CHAPTER_ACTIONS,
  scene: SCENE_OPTIONS,
  mountScene: mountElNinoScene,
  mountUi: mountElNinoUi,
});
