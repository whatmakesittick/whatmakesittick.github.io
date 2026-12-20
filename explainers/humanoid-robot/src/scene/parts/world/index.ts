import { Group } from 'three';
import type { Object3D } from 'three';
import type { BuildWorld, FixedLabelId } from '../types';
import { buildBeams } from './beams';
import { buildCart } from './cart';
import { buildFixture } from './fixture';
import { buildFloor } from './floor';
import { buildLine } from './line';
import { buildShadows } from './shadows';

export const buildWorld: BuildWorld = function* (context) {
  const group = new Group();
  group.name = 'world';
  group.add(buildFloor(context));
  yield;
  group.add(buildBeams(context));
  yield;
  const fixture = buildFixture(context);
  group.add(fixture.group);
  yield;
  group.add(buildCart(context), buildLine(context));
  yield;
  const shadows = buildShadows(context);
  group.add(shadows.mesh);
  return {
    group,
    labels: new Map<FixedLabelId, Object3D>([['fixture', fixture.label]]),
    setState: (state) => shadows.follow(state),
    update: () => false,
    floorAt: () => 0,
    dispose: () => undefined,
  };
};
