import type { Choice, ViewToggle } from '@core/explainer';
import { parseOption } from '@core/ui/parse';
import { REGISTRATION_IDS } from '../ids';
import type { ViewId } from '../ids';
import { noteName } from '../model/scale';
import { REGISTRATIONS, registrationOf } from '../model/stops';
import type { PipeOrganStoreState } from '../state';

const SOUND_ICON =
  '<path d="M3.5 9.5h3.5l5-4.5v14l-5-4.5H3.5Z" /><path d="M15.5 9a4 4 0 0 1 0 6" /><path d="M18.5 6a8 8 0 0 1 0 12" />';
const WIND_ICON =
  '<path d="M3 8h11a2.5 2.5 0 1 0-2.5-2.5" /><path d="M3 12h16a2.5 2.5 0 1 1-2.5 2.5" /><path d="M3 16h7a2.5 2.5 0 1 1-2.5 2.5" />';
const CUTAWAY_ICON =
  '<path d="M12 3 20.5 7.5v9L12 21l-8.5-4.5v-9Z" /><path d="M3.5 7.5 12 12l8.5-4.5" /><path d="M12 12v9" /><path d="m15 9.5 5.5-2" />';
const LABELS_ICON =
  '<path d="M3.5 11.5V4.5a1 1 0 0 1 1-1h7l9 9-8 8Z" /><circle cx="8" cy="8" r="1.6" />';

export const NOTE_OPTIONS: readonly string[] = ['36', '48', '60', '72', '84'];

function noteOptionKey(value: string): string {
  const { name, octave } = noteName(Number(value));
  return `controls.noteOptions.${name}${octave}`;
}

export const ORGAN_CHOICES: readonly Choice<PipeOrganStoreState>[] = [
  {
    id: 'note',
    labelKey: 'controls.note',
    shortcut: 'N',
    options: NOTE_OPTIONS.map((value) => ({ value, labelKey: noteOptionKey(value) })),
    select: (state) => String(state.note),
    apply: (state, value) => state.setNote(Number(parseOption(value, NOTE_OPTIONS))),
  },
  {
    id: 'stops',
    labelKey: 'controls.stops',
    shortcut: 'P',
    options: REGISTRATION_IDS.map((id) => ({ value: id, labelKey: `controls.stopOptions.${id}` })),
    select: (state) => registrationOf(state.stops) ?? '',
    apply: (state, value) => state.setStops(REGISTRATIONS[parseOption(value, REGISTRATION_IDS)]),
  },
];

function viewToggle(view: ViewId, shortcut: string, icon: string): ViewToggle {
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
  viewToggle('sound', 'S', SOUND_ICON),
  viewToggle('wind', 'W', WIND_ICON),
  viewToggle('cutaway', 'C', CUTAWAY_ICON),
  viewToggle('labels', 'L', LABELS_ICON),
];
