import './style.css';
import { defineExplainer } from '@core/explainer';
import type { Timeline } from '@core/explainer';
import { SCENE_OPTIONS, mountCoffeeScene } from './scene';
import { PART_INFO } from './scene/partInfo';
import { PRESETS, createCoffeeStore } from './state';
import type { CoffeeStore, CoffeeStoreState } from './state';
import { DEFAULT_MACHINE, createCoffeeTimeline } from './timeline';
import {
  CHAPTER_ACTIONS,
  COFFEE_READOUTS,
  MACHINE_CHOICES,
  VIEW_TOGGLES,
  mountCoffeeGauge,
  mountCoffeeUi,
} from './ui';

interface BoundCoffee {
  timeline: Timeline;
  createStore(): CoffeeStore;
}

function bindTimelineToStore(): BoundCoffee {
  let getState: () => Pick<CoffeeStoreState, 'machine'> = () => ({ machine: DEFAULT_MACHINE });
  const timeline = createCoffeeTimeline(() => getState().machine);
  const createStore = () => {
    const store = createCoffeeStore({}, timeline);
    getState = store.getState;
    return store;
  };
  return { timeline, createStore };
}

const coffee = bindTimelineToStore();

export default defineExplainer<CoffeeStoreState>({
  timeline: coffee.timeline,
  presets: PRESETS,
  parts: PART_INFO,
  createStore: coffee.createStore,
  dock: { choices: MACHINE_CHOICES, toggles: VIEW_TOGGLES },
  readouts: COFFEE_READOUTS,
  actions: CHAPTER_ACTIONS,
  scene: SCENE_OPTIONS,
  mountScene: mountCoffeeScene,
  mountGauge: mountCoffeeGauge,
  mountUi: mountCoffeeUi,
});
