import { Group } from 'three';
import type { Object3D } from 'three';
import { box } from '@core/scene/geometry/box';
import type { Steps } from '@core/scene/pacing';
import { anchorAt } from '@core/scene/parts';
import { MACHINE_NAME_PARTS, MACHINE_PARTS } from '../../ids';
import type { MachineId, PartId } from '../../ids';
import { FOOTPRINTS, MACHINE_ORIGINS, PART_POSITIONS } from '../../model/layout';
import { StaticParts } from './context';
import type { MachineBuild, PartContext } from './context';

export function* buildStubMachine(context: PartContext, id: MachineId): Steps<MachineBuild> {
  const root = new Group();
  root.position.x = MACHINE_ORIGINS[id];
  const { x, y, z } = FOOTPRINTS[id];
  const parts = new StaticParts(context);
  parts.add(
    MACHINE_NAME_PARTS[id],
    'plasticMid',
    box({ minX: x[0], maxX: x[1], minY: y[0], maxY: y[1], minZ: z[0], maxZ: z[1] }),
  );
  parts.flush(root);
  const anchors = new Map<PartId, Object3D>();
  MACHINE_PARTS[id].forEach((part) => anchors.set(part, anchorAt(root, ...PART_POSITIONS[part])));
  yield;
  return {
    id,
    root,
    anchors,
    hidden: [],
    setState: () => {},
    setSection: () => {},
    setCloseUp: () => {},
  };
}
