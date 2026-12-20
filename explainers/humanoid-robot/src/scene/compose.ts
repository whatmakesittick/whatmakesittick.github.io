import { Group, Object3D } from 'three';
import { ResourceTracker } from '@core/scene/resources';
import type { Steps } from '@core/scene/pacing';
import { ANCHOR_IDS } from '../ids';
import type { AnchorId, AssemblyState, LabelSet, PartId } from '../ids';
import type { Assembly, AssemblyResources } from './assembly';
import { anchorFrames, regionBox } from './frames';
import type { PartContext } from './parts/context';
import type { FixedLabelId, PartBuilders, ScenePart } from './parts/types';

function noop(): void {}

function anchorObjects(): Record<AnchorId, Object3D> {
  return Object.fromEntries(ANCHOR_IDS.map((id) => [id, new Object3D()])) as Record<
    AnchorId,
    Object3D
  >;
}

function placeAnchors(anchors: Record<AnchorId, Object3D>, state: AssemblyState): void {
  const frames = anchorFrames(state.reading);
  ANCHOR_IDS.forEach((id) => {
    anchors[id].position.set(...frames[id].position);
    anchors[id].quaternion.set(...frames[id].quaternion);
  });
}

function fixedLabels(parts: readonly ScenePart[]): Map<FixedLabelId, Object3D> {
  return new Map(parts.flatMap((part) => [...part.labels]));
}

export function* composeAssembly(
  resources: AssemblyResources,
  initial: AssemblyState,
  builders: PartBuilders,
): Steps<Assembly> {
  const tracker = new ResourceTracker();
  const context: PartContext = {
    materials: resources.materials,
    textures: resources.textures,
    tracker,
    environment: resources.environment ?? null,
    invalidate: resources.invalidate ?? noop,
    scheme: initial.scheme,
    software: resources.software ?? false,
  };
  const world = yield* builders.world(context);
  yield;
  const robots = yield* builders.robots(context);
  yield;
  const spare = yield* builders.spare(context);
  yield;
  const effects = yield* builders.effects(context);
  const parts: readonly ScenePart[] = [world, robots, spare, effects];
  const anchors = anchorObjects();
  const root = new Group();
  root.add(...parts.map(({ group }) => group), ...Object.values(anchors));
  const fixed = fixedLabels(parts);
  const labelSets: Readonly<Record<LabelSet, ReadonlyMap<PartId, Object3D>>> = {
    walker: new Map<PartId, Object3D>([...robots.walker.bodyLabels, ...fixed]),
    unfinished: new Map<PartId, Object3D>([...robots.unfinished.bodyLabels, ...fixed]),
  };
  let state = initial;

  const setState = (next: AssemblyState): void => {
    state = next;
    parts.forEach((part) => part.setState(next));
    placeAnchors(anchors, next);
    root.updateMatrixWorld(true);
  };

  setState(initial);
  return {
    root,
    setState,
    update: (deltaSeconds, cameraDistance) =>
      parts.map((part) => part.update(deltaSeconds, cameraDistance)).some(Boolean),
    labelAnchors: () => labelSets[state.labelSet],
    anchor: (id) => anchors[id],
    region: (id) => regionBox(id, state.reading),
    chaseTarget: () => {
      const [x, , z] = state.reading.skeleton.pelvis.position;
      return { position: [x, 0, z], heading: 0 };
    },
    floorAt: (x, z) => world.floorAt(x, z),
    dispose() {
      parts.forEach((part) => part.dispose());
      tracker.dispose();
    },
  };
}
