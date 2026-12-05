import type { Choice, ViewToggle } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { BODY_IDS } from '../ids';
import type { WhaleStoreState } from '../state';

const LABELS_ICON =
  '<path d="M3.5 11.5V4.5a1 1 0 0 1 1-1h7l9 9-8 8Z" /><circle cx="8" cy="8" r="1.6" />';
const PULSES_ICON =
  '<circle cx="6" cy="12" r="1.8" /><path d="M10.5 8a5.5 5.5 0 0 1 0 8" /><path d="M14.5 5a10 10 0 0 1 0 14" /><path d="M18.5 2.5a13.5 13.5 0 0 1 0 19" />';
const SOUND_ICON =
  '<path d="M3.5 9.5h3.5l5-4.5v14l-5-4.5H3.5Z" /><path d="M15.5 9a4 4 0 0 1 0 6" /><path d="M18.5 6a8 8 0 0 1 0 12" />';
const MUSIC_ICON =
  '<path d="M9 18V5l11-2v13" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="17.5" cy="16" r="2.5" />';

export function applyBody(state: WhaleStoreState, value: string): void {
  state.setBody(parseOption(value, BODY_IDS));
}

export const BODY_CHOICES: readonly Choice<WhaleStoreState>[] = [
  {
    id: 'body',
    labelKey: 'controls.body',
    shortcut: 'B',
    options: BODY_IDS.map((id) => ({ value: id, labelKey: `controls.bodyOptions.${id}` })),
    select: (state) => state.body,
    apply: applyBody,
  },
];

function viewToggle(view: string, shortcut: string, icon: string): ViewToggle {
  return {
    view,
    shortcut,
    nameKey: `controls.views.${view}.name`,
    shortKey: `controls.views.${view}.short`,
    hintKey: `controls.views.${view}.hint`,
    icon,
  };
}

export const VIEW_TOGGLES: readonly ViewToggle[] = [
  viewToggle('labels', 'L', LABELS_ICON),
  viewToggle('pulses', 'P', PULSES_ICON),
  viewToggle('sound', 'S', SOUND_ICON),
  viewToggle('music', 'M', MUSIC_ICON),
];
