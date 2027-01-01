import type {
  AirReading,
  AssemblyState,
  CameraView,
  HouseReading,
  RadarReading,
  ShownId,
  StormReading,
  TornadoInputs,
} from '../ids';
import { minutesAt, phaseAt } from './clock';
import { QUIET_GUST_KMH, degreeOf } from './damage';
import { DAY_SPREAD_C, baseOf } from './funnel';
import { flowAt } from './minutes';
import { CHEYENNE_KM, beamAt } from './radar';
import { SCAN_MINUTES } from './radarPicture';
import { DAY_BASE_M, stormAt } from './storm';
import { sunAt } from './sun';
import { EL_RENO, tornadoOf } from './tornado';
import { paceOf, viewOf } from './views';
import { DAY_SWIRL, RING_RANGE, ringAt } from './vortex';
import { DAY_SHEAR_MS } from './wind';

export const OPENING: TornadoInputs = {
  preset: 'storm',
  view: { clouds: true, air: false, radar: false, labels: true },
  held: true,
  shearMs: DAY_SHEAR_MS,
  ringM: RING_RANGE.max,
  spreadC: DAY_SPREAD_C,
  swirl: DAY_SWIRL,
  stand: 'inside',
  record: 'goshen',
  gustKmh: QUIET_GUST_KMH,
  radarKm: CHEYENNE_KM,
  signal: 'rain',
  rides: 0,
};

function shownInside({ stand, record, swirl }: TornadoInputs): ShownId {
  if (stand === 'compare') return record === 'elReno' ? 'elReno' : 'clock';
  return swirl === DAY_SWIRL ? 'clock' : 'ownVortex';
}

function shownAir({ spreadC }: TornadoInputs): ShownId {
  if (spreadC === DAY_SPREAD_C) return 'clock';
  return spreadC > DAY_SPREAD_C ? 'drierAir' : 'damperAir';
}

export function shownOf(inputs: TornadoInputs): ShownId {
  if (!inputs.held) return 'clock';
  switch (inputs.preset) {
    case 'storm':
      return inputs.shearMs === DAY_SHEAR_MS ? 'clock' : 'otherStorm';
    case 'spin':
      return 'ring';
    case 'funnel':
      return shownAir(inputs);
    case 'inside':
      return shownInside(inputs);
    case 'house':
      return 'house';
    default:
      return 'clock';
  }
}

function shownShear({ preset, held, shearMs }: TornadoInputs): number {
  return held && preset === 'storm' ? shearMs : DAY_SHEAR_MS;
}

function shownBaseM(inputs: TornadoInputs, shown: ShownId): number {
  if (shown === 'elReno') return EL_RENO.baseM;
  return shown === 'drierAir' || shown === 'damperAir' ? baseOf(inputs.spreadC) : DAY_BASE_M;
}

function airOf(inputs: TornadoInputs, view: CameraView, minutes: number): AirReading {
  return {
    ...flowAt(minutes),
    shown: inputs.view.air ? 1 : 0,
    shearMs: shownShear(inputs),
    ladder: view === 'whole',
  };
}

function radarOf({ preset, view, radarKm, signal }: TornadoInputs, minutes: number): RadarReading {
  const isRadar = preset === 'radar';
  return {
    ...beamAt(isRadar ? radarKm : CHEYENNE_KM),
    signal: isRadar ? signal : 'rain',
    minute: Math.round(minutes / SCAN_MINUTES) * SCAN_MINUTES,
    slab: isRadar,
    ground: view.radar,
  };
}

function houseOf({ gustKmh }: TornadoInputs, view: CameraView): HouseReading | null {
  return view === 'house' ? { gustKmh, degree: degreeOf(gustKmh) } : null;
}

export function assemblyStateOf(
  inputs: TornadoInputs,
  unit: number,
  ride: number | null = null,
): AssemblyState {
  const minutes = minutesAt(unit);
  const view = viewOf(inputs, unit);
  const shown = shownOf(inputs);
  const storm: StormReading = stormAt(minutes, shownShear(inputs), shownBaseM(inputs, shown));
  return {
    view,
    shown,
    phase: phaseAt(unit),
    unit,
    minutes,
    glass: inputs.view.clouds ? 0 : 1,
    storm,
    tornado: tornadoOf(inputs, unit),
    air: airOf(inputs, view, minutes),
    ring: view === 'ring' ? ringAt(inputs.ringM) : null,
    radar: radarOf(inputs, minutes),
    house: houseOf(inputs, view),
    sun: sunAt(minutes),
    pace: paceOf(view),
    rides: inputs.rides,
    ride,
  };
}
