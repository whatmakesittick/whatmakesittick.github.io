import { Object3D, Vector3 } from 'three';
import type { Group, Matrix4 } from 'three';
import type { PartId } from '../../../ids';
import type { Point3 } from '../../geometry/repair/solids';
import { PUMP } from '../repair/dimensions';
import { SHOULDER } from './armReach';
import { armStanceAt } from './armWalker';
import { placeOf } from './frames';
import { jumperBoxAt } from './lines';
import type { Moment } from './moment';
import { BETWEEN_WALKS } from './when';

const IN_MODULE = {
  pump: [-0.5, 0.6, -0.1],
  tank: [0.2, 0.64, 0.3],
  valve: [0.05, 0.5, -0.26],
  bypass: [0.42, 0.5, -0.25],
} as const satisfies Partial<Record<PartId, Point3>>;
const MODULE_TOP: Point3 = [0, PUMP.height, 0];
const HEAD = new Vector3(0, 1.72, 0.15);
const HOSES: Point3 = [1.12, 0.98, -0.2];
const PRESENT = 0.5;

export interface ModuleFrames {
  readonly old: Matrix4;
  readonly spare: Matrix4;
}

export interface SiteMarks {
  readonly labels: ReadonlyMap<PartId, Object3D>;
  update(moment: Moment, modules: ModuleFrames): void;
}

export function placeSiteAnchors(root: Group): SiteMarks {
  const labels = new Map<PartId, Object3D>();
  const mark = (id: PartId): Object3D => {
    const point = new Object3D();
    point.name = `mark-${id}`;
    labels.set(id, point);
    root.add(point);
    return point;
  };
  const pumpModule = mark('pumpModule');
  const sparePump = mark('sparePump');
  const inside = Object.entries(IN_MODULE).map(([id, at]) => ({
    point: mark(id as PartId),
    at: new Vector3(...at),
  }));
  mark('fluidLines').position.set(...HOSES);
  const jumperBox = mark('jumperBox');
  const arm = mark('arm');
  const walkers = mark('walkers');

  const update = (moment: Moment, { old, spare }: ModuleFrames) => {
    const { repair } = moment;
    sparePump.position.set(...MODULE_TOP).applyMatrix4(spare);
    const seated = moment.phase > BETWEEN_WALKS ? spare : old;
    pumpModule.position.set(...MODULE_TOP).applyMatrix4(seated);
    inside.forEach(({ point, at }) => point.position.copy(at).applyMatrix4(seated));
    jumperBox.position.copy(placeOf(jumperBoxAt(repair)));
    jumperBox.visible = repair.jumperBox > PRESENT;
    const head = HEAD.clone().applyMatrix4(armStanceAt(moment).frame);
    walkers.position.copy(head);
    walkers.visible = repair.walkers > PRESENT;
    arm.position.copy(SHOULDER).lerp(head, 0.6);
  };
  return { labels, update };
}
