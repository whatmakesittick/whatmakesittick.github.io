import './style.css';
import { defineExplainer } from '@core/explainer';
import { SCENE_OPTIONS, mountTunnelScene } from './scene';
import { PART_INFO } from './scene/partInfo';
import { PRESETS, createTunnelStore } from './state';
import type { TunnelStoreState } from './state';
import { TUNNEL_TIMELINE } from './timeline';
import {
  CHAPTER_ACTIONS,
  TUNNEL_CHOICES,
  TUNNEL_READOUTS,
  VIEW_TOGGLES,
  mountTunnelGauge,
  mountTunnelUi,
} from './ui';

export default defineExplainer<TunnelStoreState>({
  timeline: TUNNEL_TIMELINE,
  presets: PRESETS,
  parts: PART_INFO,
  createStore: () => createTunnelStore(),
  dock: { choices: TUNNEL_CHOICES, toggles: VIEW_TOGGLES },
  readouts: TUNNEL_READOUTS,
  actions: CHAPTER_ACTIONS,
  scene: SCENE_OPTIONS,
  mountScene: mountTunnelScene,
  mountGauge: mountTunnelGauge,
  mountUi: mountTunnelUi,
});
