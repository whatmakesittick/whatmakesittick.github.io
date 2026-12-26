import { clamp } from '@core/math';
import type {
  AssemblyState,
  CameraView,
  Extras,
  LinkId,
  OceanChoices,
  OceanReading,
  PartId,
  PlaceId,
  PresetId,
  YearId,
} from '../ids';
import { readKit } from '../model/kit';
import { createOcean, readOcean, runOf } from '../model/ocean';
import { TRADE_RANGE } from '../model/wind';
import { PRESETS } from './presets';
import type { ElNinoState } from './store';

export type OceanSource = Pick<ElNinoState, 'phase' | keyof OceanChoices>;
export type AssemblySource = OceanSource & Pick<ElNinoState, 'preset' | 'view'>;
export type ViewSource = Pick<ElNinoState, 'preset' | 'place' | 'view'>;
export type OceanReader = (source: OceanSource) => OceanReading;

export function createOceanReader(): OceanReader {
  const reading = createOcean();
  let last: OceanSource | null = null;
  return ({ phase, year, waves, wind }) => {
    if (last?.phase !== phase || last.year !== year || last.waves !== waves || last.wind !== wind) {
      last = { phase, year, waves, wind };
      readOcean(phase, last, reading);
    }
    return reading;
  };
}

export const liveOcean: OceanReader = createOceanReader();

export function sliderWind(source: OceanSource): number {
  const { min, max, step } = TRADE_RANGE;
  return clamp(Math.round(liveOcean(source).tradeMs / step) * step, min, max);
}

export function shownYear(choices: OceanChoices): YearId | null {
  const run = runOf(choices);
  return run === 'wind' || run === 'oneWave' ? null : choices.year;
}

const NO_EXTRAS: Extras = { floats: false, thermometer: false, airLoop: false, kit: false };
const LOOP_EXTRAS: Extras = { ...NO_EXTRAS, airLoop: true, thermometer: true };

const EXTRAS: Readonly<Record<PresetId, Extras>> = {
  tilt: NO_EXTRAS,
  cold: NO_EXTRAS,
  wave: { ...NO_EXTRAS, floats: true },
  loop: LOOP_EXTRAS,
  storms: LOOP_EXTRAS,
  ending: { ...NO_EXTRAS, kit: true, thermometer: true },
};

export function extrasOf(preset: PresetId): Extras {
  return EXTRAS[preset];
}

const PLACE_VIEWS: Readonly<Record<PlaceId, CameraView>> = {
  piura: 'coast',
  indonesia: 'west',
  atlantic: 'storms',
  world: 'tank',
};

export function viewOf({ preset, place, view }: ViewSource): CameraView {
  if (view.trueShape) return 'sheet';
  return place === null ? PRESETS[preset].camera : PLACE_VIEWS[place];
}

const LINK_PARTS: Readonly<Record<LinkId, readonly PartId[]>> = {
  trades: ['tradeWind', 'windBurst'],
  upwelling: ['upwelling', 'coldWater', 'thermocline'],
  surface: ['seaSurface', 'warmLayer', 'thermometer'],
  storms: ['stormClouds', 'airLoop'],
};

const ALL_BRIGHT: readonly PartId[] = [];

export function highlightOf({ link }: Pick<ElNinoState, 'link'>): readonly PartId[] {
  return link === null ? ALL_BRIGHT : LINK_PARTS[link];
}

export function writeAssemblyState(target: AssemblyState, source: AssemblySource): AssemblyState {
  const { phase, preset, view } = source;
  readOcean(phase, source, target.ocean);
  readKit(phase, target.kit);
  Object.assign(target.extras, extrasOf(preset));
  Object.assign(target.view, view);
  return target;
}

export function createAssemblyState(source: AssemblySource): AssemblyState {
  const { phase, preset, view } = source;
  return {
    ocean: readOcean(phase, source),
    kit: readKit(phase),
    extras: { ...extrasOf(preset) },
    view: { ...view },
  };
}
