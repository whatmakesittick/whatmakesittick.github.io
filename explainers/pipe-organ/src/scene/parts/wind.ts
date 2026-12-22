import { BoxGeometry, CylinderGeometry, RingGeometry, Vector3 } from 'three';
import type { Group, Object3D } from 'three';
import { lerp } from '@core/math';
import { meshOf } from '@core/scene/meshes';
import { anchorAt } from '@core/scene/parts';
import type { AssemblyState, PartId } from '../../ids';
import { BLOWER, RESERVOIR, TRUNK_END_X } from '../../model/layout';
import { loadKg } from '../../model/wind';
import { WIND_SYSTEM } from './windLayout';
import { merged, quads, rod, slab } from '../geometry/solids';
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

const [RX, , RZ] = RESERVOIR.centre;
const HALF_W = RESERVOIR.widthM / 2;
const HALF_D = RESERVOIR.depthM / 2;
const KG_PER_BRICK = 6;
const BRICK = { width: 0.2, height: 0.064, depth: 0.112, columns: 4, rows: 2, gap: 0.012 } as const;
const MAX_BRICKS = 16;
const FOLDS = 3;
const FOLD_DEPTH_M = 0.035;
const ROTOR_BLADES = 11;
const ROTOR_RADIUS = 0.118;
const ROTOR_TURNS_PER_SECOND = 2.2;

function foldRing(inset: number, y: number): Vector3[] {
  const [w, d] = [HALF_W - inset, HALF_D - inset];
  return [
    new Vector3(-w, y, d),
    new Vector3(w, y, d),
    new Vector3(w, y, -d),
    new Vector3(-w, y, -d),
  ];
}

function bellows() {
  const faces: Vector3[][] = [];
  const ribs: Vector3[][] = [];
  for (let step = 0; step < FOLDS * 2; step += 1) {
    const inset = (index: number) => (index % 2 === 0 ? 0.012 : FOLD_DEPTH_M + 0.012);
    const lower = foldRing(inset(step), step / (FOLDS * 2));
    const upper = foldRing(inset(step + 1), (step + 1) / (FOLDS * 2));
    for (let side = 0; side < 4; side += 1) {
      const next = (side + 1) % 4;
      faces.push([lower[side], lower[next], upper[next], upper[side]]);
    }
    if (step % 2 === 0) lower.forEach((from, side) => ribs.push([from, lower[(side + 1) % 4]]));
  }
  return {
    leather: quads(faces),
    ribs: merged(ribs.map(([from, to]) => rod(from, to, 0.006, 5))),
  };
}

function reservoirBase(context: PartContext, root: Group): void {
  const { baseY } = WIND_SYSTEM;
  const batch = new Batch(context);
  batch.add(
    'reservoir',
    'oak',
    slab(RX - HALF_W, RX + HALF_W, baseY[0], baseY[1], RZ - HALF_D, RZ + HALF_D),
  );
  [-1, 1].forEach((x) =>
    [-1, 1].forEach((z) => {
      const [cx, cz] = [RX + x * (HALF_W - 0.06), RZ + z * (HALF_D - 0.05)];
      batch.add(
        'reservoir',
        'oakDark',
        slab(cx - 0.035, cx + 0.035, 0, baseY[0], cz - 0.035, cz + 0.035),
      );
    }),
  );
  batch.add(
    'reservoir',
    'oakDark',
    slab(RX - HALF_W, RX + HALF_W, 0.07, 0.11, RZ + HALF_D - 0.07, RZ + HALF_D - 0.045),
  );
  batch.flush(root);
}

interface Duct {
  from: readonly [number, number, number];
  to: readonly [number, number, number];
}

function ductGeometry({ from, to }: Duct) {
  const half = WIND_SYSTEM.ductM / 2;
  const axis = from.findIndex((value, index) => value !== to[index]);
  const bounds = from.map((value, index) =>
    index === axis
      ? [Math.min(value, to[index]) - half, Math.max(value, to[index]) + half]
      : [value - half, value + half],
  );
  return slab(...(bounds.flat() as [number, number, number, number, number, number]));
}

function trunk(context: PartContext, finish: 'oak' | 'glassWood'): Group {
  const batch = new Batch(context);
  WIND_SYSTEM.trunk.forEach((duct) => batch.add('trunk', finish, ductGeometry(duct)));
  return batch.flush(namedGroup(`trunk:${finish}`));
}

function trunkBands(context: PartContext, root: Group): void {
  const batch = new Batch(context);
  const half = WIND_SYSTEM.ductM / 2 + 0.008;
  [0.55, 0.95, 1.32].forEach((y) => {
    const z = WIND_SYSTEM.riserZ;
    batch.add(
      'trunk',
      'iron',
      slab(TRUNK_END_X - half, TRUNK_END_X + half, y, y + 0.022, z - half, z + half),
    );
  });
  batch.flush(root);
}

interface Blower {
  root: Group;
  rotor: Group;
  shells: { solid: Group; glass: Group };
}

function blower(context: PartContext): Blower {
  const root = namedGroup('blower');
  const rotor = namedGroup('rotor');
  const [x, y, z] = BLOWER.centre;
  const [width, height, depth] = BLOWER.size;
  const radius = width / 2 - 0.008;
  const front = z + depth / 2 - 0.06;
  const face = (z: number, thick: number) =>
    new CylinderGeometry(radius, radius, thick, 36).rotateX(Math.PI / 2).translate(x, y + 0.03, z);
  const shellOf = (finish: 'ironDouble' | 'glassIron') => {
    const casing = new CylinderGeometry(radius, radius, 0.16, 36, 1, true)
      .rotateX(Math.PI / 2)
      .translate(x, y + 0.03, front - 0.08);
    return new Batch(context)
      .add('blower', finish, casing)
      .add('blower', finish, face(front, 0.008))
      .flush(namedGroup(`blower:${finish}`));
  };
  const batch = new Batch(context);
  batch.add(
    'blower',
    'iron',
    new CylinderGeometry(radius, radius, 0.01, 36)
      .rotateX(Math.PI / 2)
      .translate(x, y + 0.03, front - 0.165),
  );
  batch.add(
    'blower',
    'steel',
    new RingGeometry(radius - 0.018, radius + 0.006, 36).translate(x, y + 0.03, front + 0.007),
  );
  for (let spoke = 0; spoke < 3; spoke += 1) {
    batch.add(
      'blower',
      'steel',
      new BoxGeometry(radius * 2, 0.008, 0.006)
        .rotateZ((spoke * Math.PI) / 3)
        .translate(x, y + 0.03, front + 0.008),
    );
  }
  const motor = front - 0.25;
  batch.add(
    'blower',
    'iron',
    new CylinderGeometry(0.095, 0.095, 0.15, 24).rotateX(Math.PI / 2).translate(x, y + 0.03, motor),
  );
  for (let fin = 0; fin < 6; fin += 1) {
    batch.add(
      'blower',
      'steel',
      new CylinderGeometry(0.106, 0.106, 0.006, 24)
        .rotateX(Math.PI / 2)
        .translate(x, y + 0.03, motor - 0.06 + fin * 0.022),
    );
  }
  batch.add(
    'blower',
    'iron',
    slab(x - width / 2 - 0.02, x - 0.02, y - 0.04, y + 0.12, front - 0.15, front - 0.01),
  );
  batch.add(
    'blower',
    'oakDark',
    slab(x - width / 2, x + width / 2, 0, y - height / 2 + 0.07, z - depth / 2, z + depth / 2),
  );
  batch.add(
    'blower',
    'iron',
    slab(x - 0.1, x + 0.1, y - height / 2 + 0.07, y - 0.12, front - 0.28, front - 0.05),
  );
  batch.flush(root);

  const blade = context.tracker.track(
    new BoxGeometry(0.008, ROTOR_RADIUS - 0.035, 0.1).translate(0, (ROTOR_RADIUS + 0.035) / 2, 0),
  );
  for (let index = 0; index < ROTOR_BLADES; index += 1) {
    const spun = namedGroup('blade');
    spun.rotation.z = (index / ROTOR_BLADES) * Math.PI * 2;
    const mesh = meshOf(context, blade, materialOf(context, 'blower', 'brass'));
    mesh.rotation.y = 0.45;
    spun.add(mesh);
    rotor.add(spun);
  }
  rotor.add(
    meshOf(
      context,
      new CylinderGeometry(0.036, 0.036, 0.11, 18).rotateX(Math.PI / 2),
      materialOf(context, 'blower', 'steel'),
    ),
  );
  rotor.position.set(x, y + 0.03, front - 0.075);
  const shells = { solid: shellOf('ironDouble'), glass: shellOf('glassIron') };
  root.add(rotor, shells.solid, shells.glass);
  return { root, rotor, shells };
}

export function buildWind(context: PartContext): SceneUnit {
  const root = namedGroup('windSystem');
  const reservoir = namedGroup('reservoir');
  const weights = namedGroup('weights');
  const regulator = namedGroup('regulator');
  const trunkRoot = namedGroup('trunk');
  const { baseY, lidRestY, lidM } = WIND_SYSTEM;

  reservoirBase(context, reservoir);
  const folds = bellows();
  const solidFold = meshOf(context, folds.leather, materialOf(context, 'reservoir', 'leather'));
  const glassFold = meshOf(
    context,
    folds.leather,
    materialOf(context, 'reservoir', 'glassLeather'),
  );
  const ribs = meshOf(context, folds.ribs, materialOf(context, 'reservoir', 'oakDark'));
  const body = namedGroup('bellows', solidFold, glassFold, ribs);
  body.position.set(RX, baseY[1], RZ);
  const lid = namedGroup('lid');
  new Batch(context)
    .add('reservoir', 'oak', slab(-HALF_W, HALF_W, 0, lidM, -HALF_D, HALF_D))
    .add(
      'reservoir',
      'brass',
      slab(-HALF_W - 0.004, HALF_W + 0.004, 0.01, 0.022, HALF_D - 0.004, HALF_D + 0.004),
    )
    .flush(lid);
  reservoir.add(body, lid);

  const brickShape = slab(
    -BRICK.width / 2,
    BRICK.width / 2,
    0,
    BRICK.height,
    -BRICK.depth / 2,
    BRICK.depth / 2,
  );
  const bricks = instancedOf(
    context,
    brickShape,
    materialOf(context, 'weights', 'iron'),
    MAX_BRICKS,
  );
  const straps = instancedOf(
    context,
    slab(-0.014, 0.014, 0, BRICK.height + 0.002, -BRICK.depth / 2 - 0.002, BRICK.depth / 2 + 0.002),
    materialOf(context, 'weights', 'brass'),
    MAX_BRICKS,
  );
  weights.add(bricks, straps);

  const shells = { solid: trunk(context, 'oak'), glass: trunk(context, 'glassWood') };
  trunkRoot.add(shells.solid, shells.glass);
  trunkBands(context, trunkRoot);

  const [valveX, valveY, valveZ] = WIND_SYSTEM.regulator;
  const half = WIND_SYSTEM.ductM / 2 + 0.012;
  new Batch(context)
    .add(
      'regulator',
      'brass',
      slab(
        valveX - 0.045,
        valveX - 0.03,
        valveY - half,
        valveY + half,
        valveZ - half,
        valveZ + half,
      ),
    )
    .add(
      'regulator',
      'brass',
      slab(
        valveX + 0.03,
        valveX + 0.045,
        valveY - half,
        valveY + half,
        valveZ - half,
        valveZ + half,
      ),
    )
    .add(
      'regulator',
      'steel',
      rod(
        new Vector3(valveX, valveY, valveZ),
        new Vector3(valveX, valveY, valveZ + half + 0.05),
        0.008,
      ),
    )
    .flush(regulator);
  const flap = meshOf(
    context,
    new CylinderGeometry(0.06, 0.06, 0.01, 24).rotateZ(Math.PI / 2),
    materialOf(context, 'regulator', 'accentSoft'),
  );
  flap.position.set(valveX, valveY, valveZ);
  const crank = meshOf(
    context,
    new BoxGeometry(0.014, 0.09, 0.012).translate(0, 0.045, 0),
    materialOf(context, 'regulator', 'brass'),
  );
  crank.position.set(valveX, valveY, valveZ + half + 0.045);
  const link = meshOf(
    context,
    new CylinderGeometry(0.004, 0.004, 1, 6),
    materialOf(context, 'regulator', 'steel'),
  );
  regulator.add(flap, crank, link);

  const fan = blower(context);
  root.add(reservoir, weights, regulator, trunkRoot, fan.root);

  const weightsAnchor = anchorAt(weights, RX - 0.1, 0, RZ + 0.1);
  const anchors = new Map<PartId, Object3D>([
    ['reservoir', anchorAt(reservoir, RX - 0.36, baseY[1] + 0.05, RZ + HALF_D)],
    ['weights', weightsAnchor],
    ['regulator', anchorAt(regulator, valveX, valveY + 0.07, valveZ + half)],
    ['trunk', anchorAt(trunkRoot, TRUNK_END_X, 1.0, WIND_SYSTEM.riserZ + 0.08)],
    [
      'blower',
      anchorAt(fan.root, BLOWER.centre[0], BLOWER.centre[1] + 0.17, BLOWER.centre[2] + 0.18),
    ],
  ]);

  const lift = new Eased();
  const load = new Eased(0, 8);
  let open = 0;
  let loaded = false;

  const placeLid = () => {
    const lidY = lidRestY + lift.value * RESERVOIR.riseM;
    lid.position.set(RX, lidY, RZ);
    body.scale.y = lidY - baseY[1];
    const top = lidY + lidM;
    const perLayer = BRICK.columns * BRICK.rows;
    const count = Math.ceil(load.value);
    for (let index = 0; index < count; index += 1) {
      const layer = Math.floor(index / perLayer);
      const column = index % BRICK.columns;
      const row = Math.floor(index / BRICK.columns) % BRICK.rows;
      const falling = index === count - 1 ? (count - load.value) * 0.25 : 0;
      const x = RX + (column - (BRICK.columns - 1) / 2) * (BRICK.width + BRICK.gap) + layer * 0.03;
      const z = RZ + (row - (BRICK.rows - 1) / 2) * (BRICK.depth + BRICK.gap);
      const position = [x, top + layer * BRICK.height + falling, z] as const;
      setInstance(bricks, index, position, [1, 1, 1]);
      setInstance(straps, index, position, [1, 1, 1]);
    }
    bricks.count = count;
    straps.count = count;
    commitInstances(bricks);
    commitInstances(straps);
    weightsAnchor.position.y = top + Math.ceil(count / perLayer) * BRICK.height;
    const from = new Vector3(valveX, valveY + 0.09 * Math.cos(open), valveZ + half + 0.045);
    const to = new Vector3(RX + HALF_W - 0.03, lidY, valveZ + half + 0.045);
    link.position.copy(from).add(to).multiplyScalar(0.5);
    link.scale.y = from.distanceTo(to);
    link.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), to.sub(from).normalize());
  };

  return {
    root,
    anchors,
    setState(state: AssemblyState, eased) {
      const { view } = state;
      solidFold.visible = !view.cutaway;
      glassFold.visible = view.cutaway;
      shells.solid.visible = !view.cutaway;
      shells.glass.visible = view.cutaway;
      fan.shells.solid.visible = !view.cutaway;
      fan.shells.glass.visible = view.cutaway;
      open = lerp(0, Math.PI / 2.2, state.regulatorOpen);
      flap.rotation.z = open;
      crank.rotation.z = -open * 0.6;
      lift.aim(state.reservoirLift, eased);
      load.aim(Math.round(loadKg(state.windMm) / KG_PER_BRICK), eased && loaded);
      loaded = true;
      placeLid();
    },
    ease(deltaSeconds) {
      const moving = [lift.step(deltaSeconds), load.step(deltaSeconds)].some(Boolean);
      if (moving) placeLid();
      return moving;
    },
    animate(seconds) {
      fan.rotor.rotation.z = -seconds * ROTOR_TURNS_PER_SECOND * Math.PI * 2;
    },
  };
}
