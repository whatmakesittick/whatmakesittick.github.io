import type { ViewToggle } from '@core/explainer';
import { LABELS_ICON } from '@core/ui/icons';
import { viewToggle } from '@core/ui/viewToggles';
import type { ViewId } from '../ids';
import { AIR_ICON, CLOUDS_ICON, RADAR_ICON } from './icons';

export const VIEW_TOGGLES: readonly ViewToggle<ViewId>[] = [
  viewToggle('clouds', CLOUDS_ICON),
  viewToggle('air', AIR_ICON),
  viewToggle('radar', RADAR_ICON),
  viewToggle('labels', LABELS_ICON),
];
