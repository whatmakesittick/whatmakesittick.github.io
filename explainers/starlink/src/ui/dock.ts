import type { Choice, ViewToggle } from '@core/explainer';
import { LABELS_ICON } from '@core/ui/icons';
import { parseOption } from '@core/ui/parse';
import { viewToggle } from '@core/ui/viewToggles';
import { ROUTE_IDS } from '../ids';
import type { ViewId } from '../ids';
import type { StarlinkStoreState } from '../state';
import { BEAMS_ICON, LASERS_ICON, NET_ICON } from './icons';

export const STARLINK_CHOICES: readonly Choice<StarlinkStoreState>[] = [
  {
    id: 'route',
    labelKey: 'controls.route',
    shortcut: 'P',
    options: ROUTE_IDS.map((id) => ({ value: id, labelKey: `controls.routeOptions.${id}` })),
    select: ({ route }) => route,
    apply: (state, value) => state.setRoute(parseOption(value, ROUTE_IDS)),
  },
];

export const VIEW_TOGGLES: readonly ViewToggle<ViewId>[] = [
  viewToggle('beams', 'B', BEAMS_ICON),
  viewToggle('lasers', 'S', LASERS_ICON),
  viewToggle('net', 'N', NET_ICON),
  viewToggle('labels', 'L', LABELS_ICON),
];
