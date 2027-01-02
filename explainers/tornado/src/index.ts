import './style.css';
import { defineExplainer } from '@core/explainer';
import type { Timeline } from '@core/explainer';
import type { TornadoInputs } from './ids';
import { OPENING } from './model/assemblyState';
import { SCENE_OPTIONS, mountTornadoScene } from './scene';
import { PART_INFO } from './scene/partInfo';
import { PRESETS, createTornadoStore } from './state';
import type { TornadoStore, TornadoStoreState } from './state';
import { createTornadoTimeline } from './timeline';
import { CHAPTER_ACTIONS, TORNADO_READOUTS, VIEW_TOGGLES, mountGauge, mountTornadoUi } from './ui';

interface BoundTornado {
  timeline: Timeline;
  createStore(): TornadoStore;
}

function bindTimelineToStore(): BoundTornado {
  let getPicture: () => TornadoInputs = () => OPENING;
  const timeline = createTornadoTimeline(() => getPicture());
  const createStore = () => {
    const store = createTornadoStore({}, timeline);
    const speakOfThisStore = () => {
      getPicture = store.getState;
    };
    speakOfThisStore();
    store.subscribe(speakOfThisStore);
    return store;
  };
  return { timeline, createStore };
}

const tornado = bindTimelineToStore();

export default defineExplainer<TornadoStoreState>({
  timeline: tornado.timeline,
  presets: PRESETS,
  parts: PART_INFO,
  createStore: tornado.createStore,
  dock: { choices: [], toggles: VIEW_TOGGLES },
  readouts: TORNADO_READOUTS,
  actions: CHAPTER_ACTIONS,
  scene: SCENE_OPTIONS,
  mountScene: mountTornadoScene,
  mountGauge,
  mountUi: mountTornadoUi,
});
