import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  MeshStandardMaterial,
  TubeGeometry,
  Vector3,
} from 'three';
import type { Group, InstancedMesh, Object3D } from 'three';
import { lerp } from '@core/math';
import { registered, meshOf } from '@core/scene/meshes';
import { anchorAt } from '@core/scene/parts';
import { STOP_IDS } from '../../ids';
import type { AssemblyState, PartId, StopId } from '../../ids';
import { CHEST, KEY_NOTES, PALLET, RANK_Z, pipeX, slotWidth } from '../../model/layout';
import { PALLET_TRAVEL_MM } from '../../model/note';
import { FINISHES } from '../finishes';
import { CHEST_BUILD, CHEST_HALF_X, MM } from '../constants';
import { merged, slab } from '../geometry/solids';
import {
  Batch,
  commitInstances,
  instancedOf,
  materialOf,
  namedGroup,
  setInstance,
} from './context';
import type { PartContext, SceneUnit } from './context';
import { Eased } from './ease';
import { holeRadius, keyPipes } from './pipeTable';
import type { RankPipe } from './pipeTable';

const [BOX_Y0, BOX_Y1] = CHEST.palletBoxY;
const [CHANNEL_Y0, CHANNEL_Y1] = CHEST.channelY;
const [BACK_Z, FRONT_Z] = CHEST.z;
const { wallM, floorM, barM, boxBackZ, openingZ, tableY, sliderY, toeY } = CHEST_BUILD;
const BOTTOM_M = 0.008;
const FLOOR_TOP = BOX_Y0 + floorM;
const PALLET_UNDER = CHANNEL_Y0 - CHEST_BUILD.palletThickM;
const PULL_ARM = CHEST_BUILD.pullZ - PALLET.hingeZ;
const SPRING_ARM = CHEST_BUILD.springZ - PALLET.hingeZ;
const CAP_M = 0.002;
const PLAYED_COIL = 1.5;
const CAP_PIECES = 48;
const GAP_SHARE = 1.5;

type Interval = readonly [from: number, to: number];

const BOTTOM_RUNS: readonly Interval[] = [
  [BACK_Z, openingZ[0]],
  [openingZ[1], FRONT_Z],
];

function sliderRun(stop: StopId): Interval {
  const half = CHEST_BUILD.sliderHalfDepthM[stop];
  return [RANK_Z[stop] - half, Math.min(RANK_Z[stop] + half, FRONT_Z - wallM)];
}

function gapsIn([from, to]: Interval, holes: readonly Interval[]): Interval[] {
  const sorted = [...holes].filter(([a, b]) => b > from && a < to).sort((a, b) => a[0] - b[0]);
  const solid: Interval[] = [];
  let at = from;
  sorted.forEach(([a, b]) => {
    if (a > at) solid.push([at, a]);
    at = Math.max(at, b);
  });
  if (to > at) solid.push([at, to]);
  return solid;
}

function shell(context: PartContext, finish: 'oak' | 'glassWood', end: 'both' | 'left' | 'right') {
  const batch = new Batch(context);
  const half = CHEST_HALF_X;
  if (end !== 'right') {
    batch.add('windChest', finish, slab(-half, half, BOX_Y0, FLOOR_TOP, boxBackZ, FRONT_Z));
    batch.add(
      'windChest',
      finish,
      slab(-half, half, FLOOR_TOP, BOX_Y1, boxBackZ, boxBackZ + wallM),
    );
    batch.add('windChest', finish, slab(-half, half, FLOOR_TOP, BOX_Y1, FRONT_Z - wallM, FRONT_Z));
    batch.add(
      'windChest',
      finish,
      slab(-half, half, CHANNEL_Y0, CHANNEL_Y1, FRONT_Z - wallM, FRONT_Z),
    );
    batch.add('windChest', finish, slab(-half - wallM, -half, BOX_Y0, CHANNEL_Y1, BACK_Z, FRONT_Z));
  }
  if (end !== 'left') {
    batch.add('windChest', finish, slab(half, half + wallM, BOX_Y0, CHANNEL_Y1, BACK_Z, FRONT_Z));
  }
  return batch;
}

function boards(context: PartContext, closed: Group): Batch {
  const batch = new Batch(context);
  const half = CHEST_HALF_X;
  batch.add('windChest', 'oak', slab(-half, half, ...tableY, BACK_Z, FRONT_Z), 'boards');
  batch.add('windChest', 'oak', slab(-half, half, ...toeY, BACK_Z, FRONT_Z), 'boards');
  batch.add(
    'windChest',
    'pine',
    slab(-half, half, toeY[1] - 0.004, toeY[1] + 0.001, FRONT_Z, FRONT_Z + 0.008),
    'boards',
  );
  batch.add(
    'windChest',
    'pine',
    slab(-half, half, BOX_Y0, BOX_Y0 + 0.014, FRONT_Z, FRONT_Z + 0.008),
    'boards',
  );
  BOTTOM_RUNS.forEach(([from, to]) =>
    batch.add(
      'windChest',
      'oakDark',
      slab(-half, half, CHANNEL_Y0, CHANNEL_Y0 + BOTTOM_M, from, to),
      'boards',
    ),
  );
  batch.add(
    'windChest',
    'oakDark',
    slab(-half, half, CHANNEL_Y0, CHANNEL_Y1, BACK_Z, BACK_Z + wallM),
    'boards',
  );
  gapsIn([BACK_Z, FRONT_Z], STOP_IDS.map(sliderRun)).forEach(([from, to]) =>
    batch.add('windChest', 'oakDark', slab(-half, half, ...sliderY, from, to), 'boards'),
  );
  const [x0, x1] = [-half - wallM, half + wallM];
  new Batch(context)
    .add('windChest', 'oak', slab(x0, x1, ...sliderY, FRONT_Z - wallM, FRONT_Z), 'boards')
    .flush(closed);
  return batch;
}

function bars(context: PartContext): InstancedMesh {
  const bar = new BoxGeometry(barM, CHANNEL_Y1 - CHANNEL_Y0, FRONT_Z - BACK_Z - wallM * 2);
  const mesh = instancedOf(
    context,
    bar,
    materialOf(context, 'channel', 'pine', 'rows'),
    KEY_NOTES.length + 1,
  );
  const edges = [
    ...KEY_NOTES.map((note) => pipeX(note) - slotWidth(note) / 2),
    pipeX(KEY_NOTES[KEY_NOTES.length - 1]) + slotWidth(KEY_NOTES[KEY_NOTES.length - 1]) / 2,
  ];
  edges.forEach((x, index) =>
    setInstance(mesh, index, [x, (CHANNEL_Y0 + CHANNEL_Y1) / 2, (BACK_Z + FRONT_Z) / 2], [1, 1, 1]),
  );
  commitInstances(mesh);
  return mesh;
}

function palletGeometry() {
  const length = PALLET.frontZ - PALLET.hingeZ + 0.012;
  const thick = CHEST_BUILD.palletThickM;
  return {
    wood: slab(-0.5, 0.5, -thick, -0.004, 0, length),
    leather: slab(-0.5, 0.5, -0.004, 0, 0, length),
  };
}

function springGeometry() {
  const turns = 6;
  const points = Array.from({ length: turns * 10 + 1 }, (_, index) => {
    const angle = (index / 10) * Math.PI * 2;
    return new Vector3(Math.cos(angle) * 0.008, index / (turns * 10), Math.sin(angle) * 0.008);
  });
  return new TubeGeometry(new CatmullRomCurve3(points), turns * 14, 0.0016, 5);
}

interface Valves {
  root: { pallet: Group; spring: Group };
  choose(note: number): void;
  open(share: number): void;
}

function valves(context: PartContext): Valves {
  const pallet = namedGroup('pallet');
  const spring = namedGroup('spring');
  const count = KEY_NOTES.length;
  const { wood, leather } = palletGeometry();
  const wire = new CylinderGeometry(0.0016, 0.0016, PALLET_UNDER - BOX_Y0, 6);
  const coil = springGeometry();
  const woodRow = instancedOf(context, wood, materialOf(context, 'pallet', 'pine', 'rows'), count);
  const leatherRow = instancedOf(
    context,
    leather,
    materialOf(context, 'pallet', 'leather', 'rows'),
    count,
  );
  const wireRow = instancedOf(context, wire, materialOf(context, 'pallet', 'brass', 'rows'), count);
  const coilRow = instancedOf(context, coil, materialOf(context, 'spring', 'steel', 'rows'), count);
  const flap = namedGroup('playedPallet');
  flap.add(
    meshOf(context, wood, materialOf(context, 'pallet', 'accent')),
    meshOf(context, leather, materialOf(context, 'pallet', 'leather')),
  );
  const playedWire = meshOf(context, wire, materialOf(context, 'pallet', 'brass'));
  const playedCoil = meshOf(context, coil, materialOf(context, 'spring', 'accent'));
  pallet.add(woodRow, leatherRow, wireRow, flap, playedWire);
  spring.add(coilRow, playedCoil);
  const wireY = (BOX_Y0 + PALLET_UNDER) / 2;
  return {
    root: { pallet, spring },
    choose(note) {
      KEY_NOTES.forEach((each, index) => {
        const shown = each === note ? 0 : 1;
        const x = pipeX(each);
        const width = slotWidth(each) * CHEST_BUILD.palletWidthShare * shown;
        [woodRow, leatherRow].forEach((row) =>
          setInstance(row, index, [x, CHANNEL_Y0, PALLET.hingeZ], [width, shown, shown]),
        );
        setInstance(wireRow, index, [x, wireY, CHEST_BUILD.pullZ], [shown, shown, shown]);
        setInstance(
          coilRow,
          index,
          [x, FLOOR_TOP, CHEST_BUILD.springZ],
          [shown, (PALLET_UNDER - FLOOR_TOP) * shown, shown],
        );
      });
      [woodRow, leatherRow, wireRow, coilRow].forEach(commitInstances);
      const x = pipeX(note);
      playedCoil.scale.set(PLAYED_COIL, 1, PLAYED_COIL);
      flap.position.set(x, CHANNEL_Y0, PALLET.hingeZ);
      flap.scale.x = slotWidth(note) * CHEST_BUILD.palletWidthShare;
      playedWire.position.set(x, wireY, CHEST_BUILD.pullZ);
      playedCoil.position.set(x, FLOOR_TOP, CHEST_BUILD.springZ);
    },
    open(share) {
      const drop = share * PALLET_TRAVEL_MM * MM;
      flap.rotation.x = Math.atan(drop / PULL_ARM);
      playedWire.position.y = wireY - drop;
      playedCoil.scale.y = PALLET_UNDER - FLOOR_TOP - drop * (SPRING_ARM / PULL_ARM);
    },
  };
}

class SectionFace {
  readonly root = namedGroup('section');
  private readonly wood: InstancedMesh;
  private readonly slider: InstancedMesh;
  private readonly duct: InstancedMesh;
  private readonly air: InstancedMesh;

  constructor(context: PartContext) {
    const unit = () => new BoxGeometry(1, 1, 1);
    this.wood = instancedOf(
      context,
      unit(),
      materialOf(context, 'windChest', 'cutWood'),
      CAP_PIECES,
    );
    this.slider = instancedOf(
      context,
      unit(),
      materialOf(context, 'slider', 'cutSlider'),
      CAP_PIECES,
    );
    this.duct = instancedOf(context, unit(), materialOf(context, 'windChest', 'duct'), CAP_PIECES);
    this.air = instancedOf(context, unit(), materialOf(context, 'channel', 'airDuct'), CAP_PIECES);
    this.root.add(this.wood, this.slider, this.duct, this.air);
  }

  draw(note: number, openness: Readonly<Record<StopId, number>>, state: AssemblyState): void {
    const x = pipeX(note) - CAP_M / 2;
    const pipes = keyPipes(note);
    const counts = { wood: 0, slider: 0, duct: 0, air: 0 };
    const put = (kind: keyof typeof counts, y: Interval, z: Interval, depth = CAP_M, shift = 0) => {
      if (z[1] - z[0] <= 0 || counts[kind] >= CAP_PIECES) return;
      setInstance(
        this[kind],
        counts[kind],
        [x - shift, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2],
        [depth, y[1] - y[0], z[1] - z[0]],
      );
      counts[kind] += 1;
    };
    const hole = (pipe: RankPipe, share = 1): Interval => {
      const half = holeRadius(pipe.diameterM) * GAP_SHARE * share;
      return [pipe.z - half, pipe.z + half];
    };
    const holes = pipes.map((pipe) => hole(pipe));
    const layer = (
      y: Interval,
      run: Interval,
      gaps: readonly Interval[],
      kind: 'wood' | 'slider',
    ) => gapsIn(run, gaps).forEach((z) => put(kind, y, z));
    put('wood', [BOX_Y0, FLOOR_TOP], [boxBackZ, CHEST_BUILD.pullZ - 0.008]);
    put('wood', [BOX_Y0, FLOOR_TOP], [CHEST_BUILD.pullZ + 0.008, FRONT_Z]);
    put('wood', [FLOOR_TOP, BOX_Y1], [boxBackZ, boxBackZ + wallM]);
    put('wood', [FLOOR_TOP, CHANNEL_Y1], [FRONT_Z - wallM, FRONT_Z]);
    layer(tableY, [BACK_Z, FRONT_Z], holes, 'wood');
    layer(toeY, [BACK_Z, FRONT_Z], holes, 'wood');
    BOTTOM_RUNS.forEach((run) => put('wood', [CHANNEL_Y0, CHANNEL_Y0 + BOTTOM_M], run));
    put('wood', [CHANNEL_Y0, CHANNEL_Y1], [BACK_Z, BACK_Z + wallM]);
    gapsIn([BACK_Z, FRONT_Z], STOP_IDS.map(sliderRun)).forEach((z) => put('wood', sliderY, z));
    STOP_IDS.forEach((stop) => {
      const gaps = pipes
        .filter((pipe) => pipe.stop === stop)
        .map((pipe) => hole(pipe, openness[stop]));
      layer(
        sliderY,
        sliderRun(stop),
        gaps.filter(([a, b]) => b > a),
        'slider',
      );
    });
    pipes.forEach((pipe, index) => {
      const z = hole(pipe);
      const fed = state.pipes[index].fed > 0;
      const reach: Interval =
        openness[pipe.stop] >= 1 ? [tableY[0], toeY[1]] : [tableY[0], sliderY[0]];
      put('duct', reach, z, CAP_M / 4, 0.004);
      if (openness[pipe.stop] < 1) put('duct', toeY, z, CAP_M / 4, 0.004);
      if (fed && state.view.wind) put('air', reach, z, CAP_M / 4, 0.002);
    });
    (Object.keys(counts) as (keyof typeof counts)[]).forEach((kind) => {
      this[kind].count = counts[kind];
      commitInstances(this[kind]);
    });
  }
}

export function buildChest(context: PartContext): SceneUnit {
  const root = namedGroup('windChest');
  const solid = namedGroup('chestSolid');
  const glass = namedGroup('chestGlass');
  const glassEnd = namedGroup('chestGlassEnd');
  const solidOnly = namedGroup('chestClosed');
  shell(context, 'oak', 'both').flush(solid);
  shell(context, 'glassWood', 'left').flush(glass);
  shell(context, 'glassWood', 'right').flush(glassEnd);
  boards(context, solidOnly).flush(root);

  const channel = namedGroup('channel');
  const channelAir = registered(context, 'channel', new MeshStandardMaterial(FINISHES.airDuct));
  const fill = meshOf(context, new BoxGeometry(1, 1, 1), channelAir);
  fill.renderOrder = 1;
  channel.add(bars(context), fill);

  const slider = namedGroup('slider');
  const sliders = STOP_IDS.map((stop) => {
    const [from, to] = sliderRun(stop);
    const strip = merged([
      slab(
        -CHEST_HALF_X - CHEST_BUILD.sliderEndM,
        CHEST_HALF_X - CHEST_BUILD.sliderTravelM,
        ...sliderY,
        from,
        to,
      ),
      slab(
        -CHEST_HALF_X - CHEST_BUILD.sliderEndM - 0.014,
        -CHEST_HALF_X - CHEST_BUILD.sliderEndM,
        sliderY[0] - 0.006,
        sliderY[1] + 0.006,
        from + 0.012,
        to - 0.012,
      ),
    ]);
    const mesh = meshOf(context, strip, materialOf(context, 'slider', 'brass', 'boards'));
    slider.add(mesh);
    return { stop, mesh, pull: new Eased() };
  });

  const valve = valves(context);
  const face = new SectionFace(context);
  root.add(
    solid,
    glass,
    glassEnd,
    solidOnly,
    channel,
    slider,
    valve.root.pallet,
    valve.root.spring,
    face.root,
  );

  const anchors = new Map<PartId, Object3D>([
    ['windChest', anchorAt(root, 1.62, (BOX_Y0 + BOX_Y1) / 2, FRONT_Z)],
    ['pallet', anchorAt(valve.root.pallet, 0, PALLET_UNDER, 0.44)],
    ['spring', anchorAt(valve.root.spring, 0, (FLOOR_TOP + PALLET_UNDER) / 2, CHEST_BUILD.springZ)],
    ['channel', anchorAt(channel, 0, (CHANNEL_Y0 + CHANNEL_Y1) / 2 + 0.01, -0.18)],
    ['slider', anchorAt(slider, 0, (sliderY[0] + sliderY[1]) / 2, RANK_Z.principal8 + 0.045)],
  ]);
  let shownNote = -1;
  let last: AssemblyState | null = null;
  const openness = () =>
    Object.fromEntries(sliders.map(({ stop, pull }) => [stop, pull.value])) as Record<
      StopId,
      number
    >;
  const placeSliders = () => {
    sliders.forEach(
      ({ mesh, pull }) => (mesh.position.x = -pull.value * CHEST_BUILD.sliderTravelM),
    );
    if (last?.section) face.draw(last.note, openness(), last);
  };

  return {
    root,
    anchors,
    setState(state: AssemblyState, eased) {
      last = state;
      const { view, note, section } = state;
      if (note !== shownNote) {
        shownNote = note;
        valve.choose(note);
        (['pallet', 'spring', 'channel', 'slider'] as const).forEach((part) => {
          const anchor = anchors.get(part) as Object3D;
          anchor.position.x = pipeX(note);
        });
      }
      valve.open(state.palletOpen);
      solid.visible = !view.cutaway;
      solidOnly.visible = !view.cutaway;
      glass.visible = view.cutaway;
      glassEnd.visible = view.cutaway && !section;
      channel.visible = view.cutaway;
      slider.visible = view.cutaway;
      valve.root.pallet.visible = view.cutaway;
      valve.root.spring.visible = view.cutaway;
      face.root.visible = section;
      const width = slotWidth(note) - barM;
      fill.visible = view.wind && state.channelWind > 0;
      fill.position.set(
        pipeX(note),
        (CHANNEL_Y0 + CHANNEL_Y1) / 2 + BOTTOM_M / 2,
        (BACK_Z + FRONT_Z) / 2,
      );
      fill.scale.set(width * 0.9, CHANNEL_Y1 - CHANNEL_Y0 - BOTTOM_M, FRONT_Z - BACK_Z - wallM * 2);
      channelAir.opacity = lerp(0, 0.2, state.channelWind);
      sliders.forEach(({ stop, pull }) => pull.aim(state.stops.includes(stop) ? 1 : 0, eased));
      placeSliders();
    },
    ease(deltaSeconds) {
      const moving = sliders.map(({ pull }) => pull.step(deltaSeconds)).some(Boolean);
      if (moving) placeSliders();
      return moving;
    },
  };
}
