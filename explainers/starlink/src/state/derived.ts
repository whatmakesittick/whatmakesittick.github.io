import { CAMERA_VIEW_IDS } from '../ids';
import type {
  AssemblyState,
  CameraView,
  LifeReading,
  MessageReading,
  PathReading,
  RaceReading,
  RouteId,
  StageId,
  ViewId,
} from '../ids';
import { readMessage, runOf, stageAt } from '../model/clock';
import type { ClockContext } from '../model/clock';
import { readLife } from '../model/life';
import { readPath } from '../model/path';
import { raceTimes, readRace } from '../model/race';
import { PRESETS } from './presets';
import { remembered } from './remembered';
import type { StarlinkState } from './store';

export type PathSource = Pick<StarlinkState, 'route' | 'sky'>;
export type RunSource = Pick<StarlinkState, 'race' | 'preset' | 'trip'>;
export type ClockSource = PathSource & RunSource;
export type MomentSource = ClockSource & Pick<StarlinkState, 'phase'>;
export type ViewSource = RunSource & Pick<StarlinkState, 'route' | 'phase'>;
export type LabelSource = ViewSource & Pick<StarlinkState, 'height' | 'net'>;

const pathOf = remembered(readPath);
const messageOf = remembered(readMessage);
const raceOf = remembered(readRace);
const lifeOf = remembered(readLife);
const timesOf = remembered(raceTimes);

export function livePath({ route, sky }: PathSource): PathReading {
  return pathOf(route, sky);
}

export function liveMessage(state: PathSource & Pick<StarlinkState, 'phase'>): MessageReading {
  return messageOf(livePath(state), state.phase);
}

export function liveRace({ race, phase }: MomentSource): RaceReading | null {
  return race === null ? null : raceOf(race, phase);
}

export function liveLife(state: MomentSource): LifeReading | null {
  return runOf(state) === 'life' ? lifeOf(state.phase) : null;
}

export function contextOf(state: ClockSource): ClockContext {
  const { race } = state;
  return {
    run: runOf(state),
    path: livePath(state),
    race: race === null ? null : timesOf(race),
  };
}

const RIGHT_ANGLE_DEG = 90;

export function aimOf(state: PathSource & Pick<StarlinkState, 'aim'>): number {
  return state.aim ?? RIGHT_ANGLE_DEG - livePath(state).elevationDeg;
}

const TRIP_VIEWS: Readonly<Record<RouteId, CameraView>> = { ocean: 'route', near: 'near' };

const STAGE_VIEWS: Readonly<Record<StageId, CameraView>> = {
  launch: 'stack',
  climb: 'column',
  work: 'craft',
  dodge: 'craft',
  fall: 'column',
};

export function viewOf({ race, trip, preset, route, phase }: ViewSource): CameraView {
  if (race !== null) return race === 'long' ? 'atlantic' : 'route';
  if (trip || preset === 'laser') return TRIP_VIEWS[route];
  return preset === 'life' ? STAGE_VIEWS[stageAt(phase)] : PRESETS[preset].camera;
}

const SHOWN_IN: Readonly<Record<ViewId, readonly CameraView[]>> = {
  beams: ['deck', 'ladder', 'sky', 'route', 'near', 'atlantic'],
  lasers: ['route', 'sky', 'atlantic', 'globe'],
  net: ['sky', 'route', 'near', 'atlantic', 'globe', 'stack', 'column', 'craft'],
  labels: CAMERA_VIEW_IDS,
};

export function canShow(view: CameraView, id: ViewId): boolean {
  return SHOWN_IN[id].includes(view);
}

export function createAssemblyState(source: StarlinkState): AssemblyState {
  return {
    view: viewOf(source),
    show: { ...source.view },
    route: source.route,
    skySeconds: source.sky,
    path: livePath(source),
    message: liveMessage(source),
    aimDeg: aimOf(source),
    antennas: source.antennas,
    heightKm: source.height,
    net: source.net,
    latitude: source.latitude,
    race: liveRace(source),
    life: liveLife(source),
  };
}
