import { BoxGeometry, Group, Mesh } from 'three';
import type { Object3D } from 'three';
import { STRUCTURE_GROUP, UNDIMMED_GROUP } from '@core/scene/materials';
import type { MaterialFinish } from '@core/scene/materials';
import { anchorAt } from '@core/scene/parts';
import type { Steps } from '@core/scene/pacing';
import { regionFromSpec } from '@core/scene/regions';
import type { Extent, RegionSpec } from '@core/scene/regions';
import { BENCH_PART_IDS, MOUTH_PART_IDS, PART_IDS, STOP_IDS } from '../ids';
import type { AssemblyState, PartId, RegionId, StationId, StopId } from '../ids';
import {
  BENCH,
  BLOWER,
  CASE,
  CHEST,
  CHEST_TOP_Y,
  DRAWKNOBS,
  KEYBOARD,
  KEY_NOTES,
  MOUTH_MODEL,
  PALLET,
  RESERVOIR,
  ROLLERBOARD,
  TRACKER_Z,
  TRUNK_END_X,
  WALL_Z,
  keyX,
  pipeX,
  pipeZ,
  regionBox,
  slotWidth,
} from '../model/layout';
import { KEY_DIP_MM, PALLET_TRAVEL_MM } from '../model/note';
import { noteHz, pipeSize } from '../model/scale';
import { STOP_FAMILY } from '../model/stops';
import { loadKg } from '../model/wind';
import { THEME } from '../theme';
import type { Assembly, AssemblyResources } from './assembly';

type PartBox = (state: AssemblyState) => RegionSpec;

const MM = 0.001;
const SAMPLE_STEP = 6;
const KG_PER_BRICK = 6;
const BRICK_HEIGHT_M = 0.012;
const HIDDEN_WHEN_CLOSED: ReadonlySet<PartId> = new Set([
  'rollerboard',
  'trackers',
  'pallet',
  'spring',
  'channel',
  'slider',
]);

const FINISHES = {
  wood: { color: THEME.oak, roughness: 0.7 },
  metal: { color: THEME.pipeMetal, roughness: 0.35, metalness: 0.8 },
  accent: { color: THEME.accentKey, roughness: 0.5 },
  air: { color: THEME.air, roughness: 0.4, transparent: true, opacity: 0.7 },
  iron: { color: THEME.iron, roughness: 0.6 },
  floor: { color: THEME.floor, roughness: 0.9 },
  wall: { color: THEME.wall, roughness: 1 },
} satisfies Record<string, MaterialFinish>;

type FinishId = keyof typeof FINISHES;

function box(x: number, y: number, z: number, width: number, height: number, depth: number) {
  return {
    x: [x - width / 2, x + width / 2] as Extent,
    y: [y - height / 2, y + height / 2] as Extent,
    z: [z - depth / 2, z + depth / 2] as Extent,
  };
}

function pipeBox(stop: StopId, note: number, rank = 0, ratio = 1): RegionSpec {
  const { diameterM, footM, lengthM } = pipeSize(STOP_FAMILY[stop], noteHz(note) * ratio);
  const height = footM + lengthM;
  return box(
    pipeX(note),
    CHEST_TOP_Y + height / 2,
    pipeZ(stop, rank),
    diameterM,
    height,
    diameterM,
  );
}

function playedPipe(stop: StopId): PartBox {
  return ({ note, pipes }) => {
    const pipe = pipes.find((candidate) => candidate.stop === stop);
    return pipeBox(stop, note, 0, pipe?.ratio ?? 1);
  };
}

function knobZ(stops: readonly StopId[], stop: StopId): number {
  return DRAWKNOBS.z + (stops.includes(stop) ? DRAWKNOBS.travelM : 0);
}

function mouthBox(x: number, y: number, width: number, height: number): PartBox {
  const [centreX, centreY, centreZ] = MOUTH_MODEL.centre;
  return () => box(centreX + x, centreY + y, centreZ, width, height, 0.12);
}

function benchPipe(stop: 'principal8' | 'gedackt8' | 'trumpet8'): PartBox {
  return ({ note }) => {
    const { diameterM, footM, lengthM } = pipeSize(STOP_FAMILY[stop], noteHz(note));
    const height = footM + lengthM;
    return box(BENCH.x[stop], BENCH.tableY + height / 2, BENCH.z, diameterM, height, diameterM);
  };
}

function benchDetail(
  stop: 'gedackt8' | 'trumpet8',
  place: (footM: number, lengthM: number) => number,
  height: number,
): PartBox {
  return ({ note }) => {
    const { footM, lengthM } = pipeSize(STOP_FAMILY[stop], noteHz(note));
    const y = BENCH.tableY + place(footM, lengthM);
    return box(BENCH.x[stop], y, BENCH.z + 0.1, 0.05, height, 0.03);
  };
}

const STOP_BOXES = Object.fromEntries(STOP_IDS.map((stop) => [stop, playedPipe(stop)])) as Record<
  StopId,
  PartBox
>;

const PART_BOXES: Readonly<Record<PartId, PartBox>> = {
  ...STOP_BOXES,
  case: ({ view }) =>
    view.cutaway
      ? box(0, CASE.topY / 2, CASE.backZ, CASE.halfWidthM * 2, CASE.topY, 0.04)
      : box(0, 0.75, CASE.lowerFrontZ, CASE.halfWidthM * 2, 1.5, 0.04),
  keyboard: ({ note, keyDip }) =>
    box(
      keyX(note),
      KEYBOARD.topY - keyDip * KEY_DIP_MM * MM,
      (KEYBOARD.pivotZ + KEYBOARD.frontZ) / 2,
      KEYBOARD.whiteWidthM,
      0.02,
      KEYBOARD.frontZ - KEYBOARD.pivotZ,
    ),
  drawknobs: ({ stops }) => box(-DRAWKNOBS.x, 0.9, knobZ(stops, 'principal8'), 0.04, 0.04, 0.05),
  trackers: ({ note, keyDip }) =>
    box(
      keyX(note),
      (KEYBOARD.topY + ROLLERBOARD.y[0]) / 2 - keyDip * PALLET_TRAVEL_MM * MM,
      TRACKER_Z,
      0.008,
      ROLLERBOARD.y[0] - KEYBOARD.topY,
      0.008,
    ),
  rollerboard: ({ note }) =>
    box(
      (keyX(note) + pipeX(note)) / 2,
      (ROLLERBOARD.y[0] + ROLLERBOARD.y[1]) / 2,
      ROLLERBOARD.z,
      Math.abs(pipeX(note) - keyX(note)) + 0.02,
      0.025,
      0.025,
    ),
  windChest: () =>
    box(
      0,
      (CHEST.palletBoxY[0] + CHEST_TOP_Y) / 2,
      CHEST.z[0],
      CASE.halfWidthM * 2,
      CHEST_TOP_Y - CHEST.palletBoxY[0],
      0.04,
    ),
  pallet: ({ note, palletOpen }) =>
    box(
      pipeX(note),
      CHEST.channelY[0] - 0.01 - palletOpen * PALLET_TRAVEL_MM * MM,
      (PALLET.hingeZ + PALLET.frontZ) / 2,
      slotWidth(note) * 0.8,
      0.016,
      PALLET.frontZ - PALLET.hingeZ,
    ),
  spring: ({ note }) =>
    box(pipeX(note), CHEST.palletBoxY[0] + 0.04, PALLET.frontZ - 0.06, 0.01, 0.06, 0.01),
  channel: ({ note }) =>
    box(
      pipeX(note),
      (CHEST.channelY[0] + CHEST.channelY[1]) / 2,
      (CHEST.z[0] + CHEST.z[1]) / 2,
      slotWidth(note) * 0.7,
      CHEST.channelY[1] - CHEST.channelY[0],
      CHEST.z[1] - CHEST.z[0],
    ),
  slider: ({ note, stops }) =>
    box(
      pipeX(note) + (stops.includes('principal8') ? 0 : slotWidth(note) / 2),
      CHEST.topBoardsY[0] + 0.015,
      pipeZ('principal8', 0),
      slotWidth(note) * 2,
      0.015,
      0.08,
    ),
  blower: () => box(...BLOWER.centre, ...BLOWER.size),
  reservoir: ({ reservoirLift }) => {
    const [x, y, z] = RESERVOIR.centre;
    const height = 0.14 + reservoirLift * RESERVOIR.riseM;
    return box(x, y - 0.13 + height / 2, z, RESERVOIR.widthM, height, RESERVOIR.depthM);
  },
  weights: ({ reservoirLift, windMm }) => {
    const [x, y, z] = RESERVOIR.centre;
    const height = Math.round(loadKg(windMm) / KG_PER_BRICK) * BRICK_HEIGHT_M;
    const lid = y + 0.01 + reservoirLift * RESERVOIR.riseM;
    return box(x, lid + height / 2, z, 0.5, height, 0.3);
  },
  regulator: ({ regulatorOpen }) =>
    box(RESERVOIR.centre[0] + 0.6, 0.35 + regulatorOpen * 0.04, 0.1, 0.1, 0.1, 0.1),
  trunk: () => box(TRUNK_END_X, (0.35 + CHEST.palletBoxY[0]) / 2, -0.05, 0.18, 1.15, 0.18),
  foot: mouthBox(0, -0.45, 0.3, 0.3),
  languid: mouthBox(-0.04, -0.28, 0.26, 0.04),
  flueSlit: mouthBox(0.13, -0.28, 0.03, 0.04),
  jet: ({ mouth }) => {
    const [x, y, z] = MOUTH_MODEL.centre;
    return box(x + 0.13 - (mouth?.level ?? 0) * 0.05, y - 0.12, z, 0.02, 0.26, 0.1);
  },
  upperLip: mouthBox(0.12, 0.1, 0.04, 0.16),
  lowerLip: mouthBox(0.17, -0.34, 0.04, 0.12),
  mouthBody: mouthBox(-0.04, 0.4, 0.32, 0.4),
  openPipe: benchPipe('principal8'),
  stoppedPipe: benchPipe('gedackt8'),
  stopper: benchDetail('gedackt8', (foot, length) => foot + length, 0.04),
  reedPipe: benchPipe('trumpet8'),
  tongue: benchDetail('trumpet8', (foot) => foot * 0.6, 0.08),
  shallot: benchDetail('trumpet8', (foot) => foot * 0.35, 0.05),
  tuningWire: benchDetail('trumpet8', (foot) => foot * 0.9, 0.06),
};

const PART_FINISHES: Partial<Record<PartId, FinishId>> = {
  keyboard: 'accent',
  trackers: 'accent',
  pallet: 'accent',
  channel: 'air',
  jet: 'air',
  blower: 'iron',
  weights: 'iron',
  tongue: 'accent',
  drawknobs: 'accent',
  ...(Object.fromEntries(STOP_IDS.map((stop) => [stop, 'metal'])) as Record<StopId, FinishId>),
};

const PART_STATIONS: ReadonlyMap<PartId, StationId> = new Map<PartId, StationId>([
  ...MOUTH_PART_IDS.map((part) => [part, 'mouth'] as const),
  ...BENCH_PART_IDS.map((part) => [part, 'bench'] as const),
]);

function isPartShown(part: PartId, state: AssemblyState): boolean {
  const station = PART_STATIONS.get(part);
  if (station) return station === state.station;
  return state.view.cutaway || !HIDDEN_WHEN_CLOSED.has(part);
}

function place(mesh: Mesh, { x, y, z }: RegionSpec): void {
  mesh.position.set((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2);
  mesh.scale.set(x[1] - x[0], y[1] - y[0], z[1] - z[0]);
}

class PlaceholderAssembly implements Assembly {
  readonly root = new Group();
  private readonly geometry = new BoxGeometry(1, 1, 1);
  private readonly parts = new Map<PartId, Mesh>();
  private readonly anchors = new Map<PartId, Object3D>();
  private state: AssemblyState;

  constructor({ materials }: AssemblyResources, state: AssemblyState) {
    this.state = state;
    PART_IDS.forEach((part) => {
      const finish = FINISHES[PART_FINISHES[part] ?? 'wood'];
      const mesh = this.addMesh(materials.get(part, finish));
      this.parts.set(part, mesh);
      this.anchors.set(part, anchorAt(mesh, 0, 0, 0.5));
    });
    this.addSurroundings(materials);
    this.setState(state);
  }

  setState(state: AssemblyState): void {
    this.state = state;
    this.parts.forEach((mesh, part) => {
      mesh.visible = isPartShown(part, state);
      place(mesh, PART_BOXES[part](state));
    });
  }

  update(): boolean {
    return false;
  }

  labelAnchors(): ReadonlyMap<PartId, Object3D> {
    return this.anchors;
  }

  region(id: RegionId) {
    return regionFromSpec(regionBox(id, this.state.note));
  }

  dispose(): void {
    this.geometry.dispose();
    this.root.clear();
  }

  private addMesh(material: Mesh['material']): Mesh {
    const mesh = new Mesh(this.geometry, material);
    this.root.add(mesh);
    return mesh;
  }

  private addSurroundings(materials: AssemblyResources['materials']): void {
    const floor = this.addMesh(materials.get(UNDIMMED_GROUP, FINISHES.floor));
    place(floor, box(0, -0.02, 0.4, 10, 0.04, 2.6));
    const wall = this.addMesh(materials.get(UNDIMMED_GROUP, FINISHES.wall));
    place(wall, box(0, 2.8, WALL_Z, 10, 5.6, 0.04));
    const row = materials.get(STRUCTURE_GROUP, FINISHES.metal);
    KEY_NOTES.filter((_, index) => index % SAMPLE_STEP === 0).forEach((note) =>
      place(this.addMesh(row), pipeBox('principal8', note)),
    );
  }
}

export function* createPlaceholderAssembly(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  yield;
  return new PlaceholderAssembly(resources, state);
}
