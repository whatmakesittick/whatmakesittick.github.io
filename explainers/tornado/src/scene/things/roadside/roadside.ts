import {
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  PlaneGeometry,
  Vector2,
} from 'three';
import { ResourceTracker } from '@core/scene/resources';
import { LAYERS } from '../../constants';
import {
  THING_FRAGMENT,
  THING_VERTEX,
  TREE_FRAGMENT,
  TREE_VERTEX,
  WIRE_FRAGMENT,
  WIRE_VERTEX,
} from '../../shaders/groundShader';
import { buildFarm, buildTrees } from './farm';
import { isNearGround, shaded } from '../thing';
import type { Thing, ThingContext } from '../thing';

export function buildRoadside({ landAt, shared }: ThingContext): Thing {
  const tracker = new ResourceTracker();
  const root = new Group();
  root.name = 'roadside';
  const { things, wires } = buildFarm(landAt);
  const farm = { vertexShader: THING_VERTEX, fragmentShader: THING_FRAGMENT };
  root.add(shaded(tracker, 'farm', things, farm, { ...shared }));
  const uView = { value: new Vector2(1, 1) };
  const line = {
    vertexShader: WIRE_VERTEX,
    fragmentShader: WIRE_FRAGMENT,
    side: DoubleSide,
    transparent: true,
  };
  const wire = shaded(tracker, 'wires', wires, line, { ...shared, uView });
  wire.renderOrder = LAYERS.marks;
  wire.onBeforeRender = (renderer) => {
    const target = renderer.getRenderTarget();
    if (target) uView.value.set(target.width, target.height);
    else renderer.getDrawingBufferSize(uView.value);
  };
  root.add(wire);
  const { leaves, hearts, count } = buildTrees(landAt);
  const card = new PlaneGeometry(2, 2);
  const trees = new InstancedBufferGeometry();
  trees.setAttribute('position', card.getAttribute('position'));
  trees.setIndex(card.getIndex());
  trees.setAttribute('aLeaf', new InstancedBufferAttribute(leaves, 4));
  trees.setAttribute('aHeart', new InstancedBufferAttribute(hearts, 3));
  trees.instanceCount = count;
  const leafy = { vertexShader: TREE_VERTEX, fragmentShader: TREE_FRAGMENT };
  root.add(shaded(tracker, 'trees', trees, leafy, { ...shared }));
  return {
    root,
    take(state) {
      root.visible = isNearGround(state);
    },
    update: () => false,
    dispose() {
      root.removeFromParent();
      tracker.dispose();
    },
  };
}
