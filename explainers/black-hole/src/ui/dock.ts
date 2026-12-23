import type { Choice, ViewToggle } from '@core/explainer';
import { LABELS_ICON } from '@core/ui/icons';
import { viewToggle } from '@core/ui/viewToggles';
import type { BlackHoleStoreState } from '../state';

const DISC_ICON = '<ellipse cx="12" cy="12" rx="9.5" ry="3.5" /><circle cx="12" cy="12" r="2.2" />';
const SHEET_ICON =
  '<path d="M3 8c3-2 15-2 18 0" /><path d="M3 8c0 4 5 5 7 8 1 1.5 3 1.5 4 0 2-3 7-4 7-8" /><path d="M6.5 8.5c1.5 3 3.5 4 5.5 6.5 2-2.5 4-3.5 5.5-6.5" />';
export const BLACK_HOLE_CHOICES: readonly Choice<BlackHoleStoreState>[] = [];

export const VIEW_TOGGLES: readonly ViewToggle[] = [
  viewToggle('disc', 'D', DISC_ICON),
  viewToggle('sheet', 'S', SHEET_ICON),
  viewToggle('labels', 'L', LABELS_ICON),
];
