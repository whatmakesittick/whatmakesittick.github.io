import type {
  AssemblyState,
  ColumnId,
  FrothState,
  PieceReading,
  VentId,
  VentState,
  VolcanoInputs,
} from '../ids';
import { isFountaining, lightMinutesAt, minutesAt, phaseAt } from './clock';
import { floorAt, fountainM, plumeAt, risingAt } from './episode';
import { pieceAt } from './fallout';
import { frothAtDepth } from './froth';
import { heightOf } from './launch';
import { ventAt } from './overflow';
import { sunAt } from './sun';
import { fillAt, tiltAt } from './tilt';
import { viewOf } from './views';

export const OPENING: VolcanoInputs = {
  preset: 'reservoir',
  look: 'cut',
  watch: null,
  depthM: 320,
  launchMs: null,
  tower: 'show',
  wind: 'trade',
  piece: 30,
  volcano: 'kilauea',
  view: { ground: true, cloud: true, labels: true },
};

export function shownFountainM(
  { launchMs }: Pick<VolcanoInputs, 'launchMs'>,
  vent: VentId,
  minutes: number,
): number {
  return vent === 'south' && launchMs !== null ? heightOf(launchMs) : fountainM(vent, minutes);
}

function ventState(inputs: VolcanoInputs, vent: VentId, unit: number): VentState {
  const minutes = minutesAt(unit);
  return { ...ventAt(vent, unit, minutes), fountainM: shownFountainM(inputs, vent, minutes) };
}

function columnOf({ volcano }: VolcanoInputs): ColumnId | null {
  return volcano === 'kilauea' ? null : volcano;
}

function frothOf({ depthM }: VolcanoInputs): FrothState {
  return { depthM, ...frothAtDepth(depthM) };
}

function pieceOf({ preset, piece, wind }: VolcanoInputs, unit: number): PieceReading | null {
  return preset === 'fallout' && isFountaining(unit) ? pieceAt(piece, wind) : null;
}

export function assemblyStateOf(inputs: VolcanoInputs, unit: number): AssemblyState {
  const minutes = minutesAt(unit);
  const view = viewOf(inputs, unit);
  const column = columnOf(inputs);
  return {
    view,
    look: inputs.look,
    phase: phaseAt(unit),
    unit,
    minutes,
    show: { ground: inputs.view.ground, cloud: inputs.view.cloud && column === null },
    sun: sunAt(lightMinutesAt(unit)),
    vents: { south: ventState(inputs, 'south', unit), north: ventState(inputs, 'north', unit) },
    plume: plumeAt(unit),
    floor: floorAt(unit, minutes),
    tilt: tiltAt(minutes),
    fill: fillAt(minutes),
    rising: risingAt(unit),
    froth: view === 'pipe' ? frothOf(inputs) : null,
    wind: inputs.wind,
    piece: pieceOf(inputs, unit),
    tower: inputs.preset === 'height' && inputs.tower === 'show',
    column,
  };
}
