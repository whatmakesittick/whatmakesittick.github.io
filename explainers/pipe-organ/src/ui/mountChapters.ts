import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { mountLiveReadouts } from '@core/ui/liveReadouts';
import { mountRangeWidget } from '@core/ui/rangeWidget';
import { chapterElement } from '@core/ui/sections';
import { PIPE_STOP_IDS } from '../ids';
import { KEY_DIP_MM, PALLET_TRAVEL_MM, fingerGrams, keyDip, palletOpen } from '../model/note';
import { NOTE_RANGE, noteHz, pipeSize } from '../model/scale';
import { attackSeconds, speechAt } from '../model/speech';
import { mixtureRatios, pipesOfKey, registrationOf } from '../model/stops';
import { WIND_RANGE, jetSpeed, loadKg, pascals } from '../model/wind';
import type { PipeOrganStore, PipeOrganStoreState } from '../state';
import {
  formatGrams,
  formatHz,
  formatHzList,
  formatJetSpeed,
  formatKg,
  formatLength,
  formatMilliseconds,
  formatMm,
  formatNote,
  formatPascals,
  formatPercent,
  formatRanks,
  formatStillAir,
} from './format';
import { pipeStage } from './pipeReadouts';

const NOTE_SLIDER = { ...NOTE_RANGE, step: 1 } as const;
const OTHER_CAPTION = 'other';

function mountWind(root: Document, store: PipeOrganStore): Disposer {
  return mountRangeWidget(chapterElement(root, 'wind'), store, {
    control: 'wind-pressure',
    range: WIND_RANGE,
    select: (state) => [state.windMm, state.blower] as const,
    value: ([windMm]) => windMm,
    format: ([windMm]) => formatMm(windMm),
    set: (state, windMm) => state.setWindMm(windMm),
    readouts: {
      windPascals: ([windMm]) => formatPascals(pascals(windMm)),
      bellowsLoad: ([windMm]) => formatKg(loadKg(windMm)),
      jetSpeed: ([windMm, blower]) =>
        blower ? formatJetSpeed(jetSpeed(windMm)) : formatStillAir(),
    },
  });
}

function mountAction(root: Document, store: PipeOrganStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'action'), store, {
    keyTravel: ({ phase }) => formatMm(keyDip(phase) * KEY_DIP_MM),
    palletGap: ({ phase }) => formatMm(palletOpen(phase) * PALLET_TRAVEL_MM),
    fingerForce: ({ phase }) => formatGrams(fingerGrams(phase)),
  });
}

function buildTime(state: PipeOrganStoreState): string {
  const { mouth } = speechAt(state);
  return mouth ? formatMilliseconds(attackSeconds(mouth)) : t('chapters.pipe.noFlue');
}

function mountPipe(root: Document, store: PipeOrganStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'pipe'), store, {
    pipeStage: (state) => t(`chapters.pipe.stages.${pipeStage(state)}`),
    buildTime,
    toneShare: (state) => formatPercent(speechAt(state).mouth?.level ?? 0),
  });
}

function captionOf({ stops }: PipeOrganStoreState): string {
  const registration = registrationOf(stops);
  const pipe = PIPE_STOP_IDS.find((id) => id === registration);
  return t(`chapters.length.captions.${pipe ?? OTHER_CAPTION}`);
}

function mountLength(root: Document, store: PipeOrganStore): Disposer {
  const chapter = chapterElement(root, 'length');
  return disposeAll([
    mountLiveReadouts(chapter, store, { pipeCaption: captionOf }),
    mountRangeWidget(chapter, store, {
      control: 'organ-note',
      range: NOTE_SLIDER,
      select: (state) => [state.note] as const,
      value: ([note]) => note,
      format: ([note]) => formatNote(note),
      set: (state, note) => state.setNote(note),
      readouts: {
        notePitch: ([note]) => formatHz(noteHz(note)),
        openLength: ([note]) => formatLength(pipeSize('principal', noteHz(note)).lengthM),
        stoppedLength: ([note]) => formatLength(pipeSize('flute', noteHz(note)).lengthM),
      },
    }),
  ]);
}

function drawnPipes({ note, stops }: PipeOrganStoreState) {
  return pipesOfKey(note).filter((pipe) => stops.includes(pipe.stop));
}

function pipeCount(state: PipeOrganStoreState): string {
  const pipes = drawnPipes(state);
  return pipes.length ? formatNumber(pipes.length) : t('chapters.stops.none');
}

function pitches(state: PipeOrganStoreState): string {
  const rounded = drawnPipes(state).map((pipe) => Math.round(pipe.hz));
  if (rounded.length === 0) return t('chapters.stops.none');
  return formatHzList([...new Set(rounded)].sort((a, b) => a - b));
}

function mountStops(root: Document, store: PipeOrganStore): Disposer {
  return mountLiveReadouts(chapterElement(root, 'stops'), store, {
    stopPipeCount: pipeCount,
    stopPitches: pitches,
    mixtureRanks: ({ note }) => formatRanks(mixtureRatios(note)),
  });
}

export function mountPipeOrganUi(root: Document, store: PipeOrganStore): Disposer {
  return disposeAll([
    mountWind(root, store),
    mountAction(root, store),
    mountPipe(root, store),
    mountLength(root, store),
    mountStops(root, store),
  ]);
}
