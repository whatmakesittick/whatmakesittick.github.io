import { Vector3 } from 'three';
import type { BufferGeometry, Group, Object3D } from 'three';
import { toRadians } from '@core/math';
import { anchorAt } from '@core/scene/parts';
import type { Steps } from '@core/scene/pacing';
import type { AssemblyState, PartId } from '../../../ids';
import { ARMS, SITE, TOWER } from '../../../model/layout';
import { DISTANCES, MOUNT_LOOK } from '../../constants';
import { Batch, meshOf, namedGroup } from '../context';
import type { PartContext, SceneUnit, ViewInfo } from '../context';
import { FINISH, paint } from './finishes';
import { Guides } from './guides';
import { Lattice, farBox, latticeCopy } from './lattice';
import { mountGeometry } from './mount';
import type { MountGeometry } from './mount';
import { tinted } from './members';
import { ARM_TONE, CARRIAGE_LOOK, Rig, armGeometry, armMatrix, carriageGeometry } from './rig';
import type { ArmGeometry } from './rig';

interface Distant {
  readonly near: readonly Object3D[];
  readonly far: readonly Object3D[];
}

const SIDES = [1, -1] as const;
const PAD_ONE = { beamTop: 74, angle: toRadians(48), stretch: (ARMS.length + 10) / ARMS.length };
const BLINK = { period: 2, on: 1 } as const;
const TOWER_MIDDLE = new Vector3(TOWER.centre[0], TOWER.height / 2, TOWER.centre[2]);
const FRONT = TOWER.frontX - TOWER.centre[0];
const TOWER_LABEL_Y = 45;

function padOne(
  context: PartContext,
  lattice: Lattice,
  carriage: BufferGeometry,
  arms: readonly ArmGeometry[],
  mount: MountGeometry,
): { root: Group } & Distant {
  const root = namedGroup('padOne');
  root.position.set(0, 0, SITE.padOneTower[2]);
  const copies = latticeCopy(context, lattice, 'site');
  const far = farBox(context, 'site', lattice.map);
  const tower = namedGroup('padOneTower', ...copies, far);
  tower.position.set(...TOWER.centre);
  const batch = new Batch(context);
  const steel = paint(context, 'site', FINISH.padOneArm);
  SIDES.forEach((side, index) => {
    const matrix = armMatrix(side, PAD_ONE.beamTop, PAD_ONE.angle, PAD_ONE.stretch);
    const { truss, beam } = arms[index];
    batch.addWith(steel, truss.clone().applyMatrix4(matrix));
    batch.addWith(steel, tinted(beam.clone().applyMatrix4(matrix), ARM_TONE.beam));
  });
  batch.addWith(steel, tinted(carriage.clone().translate(0, PAD_ONE.beamTop, 0), ARM_TONE.frame));
  batch.addWith(paint(context, 'site', FINISH.frame), mount.steel.clone());
  batch.addWith(paint(context, 'site', FINISH.concrete), mount.concrete.clone());
  root.add(tower);
  batch.flush(root);
  return { root, near: copies, far: [far] };
}

class TowerUnit implements SceneUnit {
  readonly root = namedGroup('tower');
  readonly anchors = new Map<PartId, Object3D>();
  private distant = false;
  private playing = false;

  private readonly lattice: Lattice;
  private readonly rig: Rig;
  private readonly guides: Guides;
  private readonly swap: Distant;

  constructor(lattice: Lattice, rig: Rig, guides: Guides, swap: Distant) {
    this.lattice = lattice;
    this.rig = rig;
    this.guides = guides;
    this.swap = swap;
  }

  setState({ playing, run: { arms }, view }: AssemblyState): void {
    this.playing = playing;
    this.rig.pose(arms);
    this.lattice.setRope(arms.beamTop + CARRIAGE_LOOK.blockTop);
    this.lattice.ghost(view.arms);
    this.guides.show(view.arms);
    this.lattice.light.visible = true;
  }

  update(_deltaSeconds: number, view: ViewInfo): boolean {
    const distant = view.camera.distanceTo(TOWER_MIDDLE) > DISTANCES.towerLattice;
    const flipped = distant !== this.distant;
    if (flipped) {
      this.distant = distant;
      this.swap.near.forEach((object) => (object.visible = !distant));
      this.swap.far.forEach((object) => (object.visible = distant));
    }
    this.lattice.light.visible = !this.playing || view.seconds % BLINK.period < BLINK.on;
    return flipped || this.playing;
  }
}

export function* buildTower(context: PartContext): Steps<SceneUnit> {
  const lattice = yield* new Lattice().build(context);
  yield;
  const arms = [armGeometry(SIDES[0])];
  yield;
  arms.push(armGeometry(SIDES[1]));
  yield;
  const carriage = carriageGeometry();
  const rig = new Rig(context, carriage, arms);
  yield;
  const mount = mountGeometry();
  const launchMount = namedGroup(
    'launchMount',
    meshOf(context, mount.concrete, paint(context, 'launchMount', FINISH.concrete)),
    meshOf(context, mount.steel, paint(context, 'launchMount', FINISH.frame)),
  );
  yield;
  const pad = padOne(context, lattice, carriage, arms, mount);
  yield;
  const guides = new Guides(context, rig);
  const unit = new TowerUnit(lattice, rig, guides, {
    near: [lattice.near, ...pad.near],
    far: [lattice.far, ...pad.far],
  });
  unit.root.add(lattice.root, rig.carriage, launchMount, pad.root, guides.travel);
  const [plus] = rig.pivots;
  const anchors: readonly [PartId, Object3D][] = [
    ['tower', anchorAt(lattice.root, FRONT, TOWER_LABEL_Y, 0)],
    ['carriage', anchorAt(rig.carriage, ...CARRIAGE_LOOK.centre)],
    ['arms', anchorAt(plus, ARMS.length / 2, -ARMS.depth / 2, 0)],
    ['catchBeams', anchorAt(plus, -ARMS.hingeX - 3, 0, -ARMS.beamWidth / 2)],
    ['launchMount', anchorAt(launchMount, MOUNT_LOOK.deckHalf, MOUNT_LOOK.deckTop - 1.5, 0)],
  ];
  anchors.forEach(([id, anchor]) => unit.anchors.set(id, anchor));
  return unit;
}
