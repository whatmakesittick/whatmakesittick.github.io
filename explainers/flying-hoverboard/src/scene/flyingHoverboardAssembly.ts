import { Group, Object3D } from 'three';
import type { Steps } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import { ANCHOR_IDS, PART_IDS } from '../ids';
import type { AnchorId, AssemblyState, FlightReading, PartId, Point } from '../ids';
import { BOARD, MOTORS, RIDER, STOPPED_MOTOR, surfaceY } from '../model';
import type { Assembly, AssemblyResources, Compile } from './assembly';
import { buildBoard } from './parts/board';
import type { BuildContext } from './parts/context';
import { buildEffects } from './parts/effects';
import { createRider } from './parts/rider';
import type { Rider } from './parts/rider';
import { buildWorld } from './parts/world';
import { gorgeEnvironment } from './parts/world/environment';
import { applyBoardPose, boardPoint } from './pose';

const HEAD_HEIGHT = RIDER.soleY + RIDER.stature - 0.1;
const SIDE_TOE_Z = Math.max(...MOTORS.map((motor) => motor.z));

type AnchorPlacer = (flight: FlightReading) => Point;

const STOPPED = MOTORS[STOPPED_MOTOR];

const ANCHOR_PLACES: Readonly<Record<AnchorId, AnchorPlacer>> = {
  board: (flight) => flight.position,
  sideMotorsToe: (flight) => boardPoint(flight, [0, BOARD.propY, SIDE_TOE_Z]),
  stoppedMotor: (flight) => boardPoint(flight, [STOPPED.x, BOARD.propY, STOPPED.z]),
};

function hiddenObjects(root: Object3D): Object3D[] {
  const hidden: Object3D[] = [];
  root.traverse((object) => {
    if (!object.visible) hidden.push(object);
  });
  return hidden;
}

export function* createFlyingHoverboardAssembly(
  resources: AssemblyResources,
  initial: AssemblyState,
): Steps<Assembly> {
  const tracker = new ResourceTracker();
  const context: BuildContext = {
    materials: resources.materials,
    textures: resources.textures,
    tracker,
    environment: gorgeEnvironment(tracker),
    invalidate: resources.invalidate ?? (() => {}),
  };
  const root = new Group();
  const world = yield* buildWorld(context);
  root.add(world.root);
  yield;
  const board = yield* buildBoard(context);
  root.add(board.root);
  yield;
  const effects = yield* buildEffects(context);
  root.add(effects.worldRoot);
  board.root.add(effects.boardRoot);
  const riderLabel = new Object3D();
  riderLabel.position.y = HEAD_HEIGHT;
  board.riderMount.add(riderLabel);
  const anchors: Readonly<Record<AnchorId, Object3D>> = {
    board: new Object3D(),
    sideMotorsToe: new Object3D(),
    stoppedMotor: new Object3D(),
  };
  root.add(...Object.values(anchors));
  let state = initial;
  let rider: Rider | null = null;
  let disposed = false;

  function apply(next: AssemblyState): void {
    state = next;
    const { flight } = next;
    applyBoardPose(board.root, flight);
    board.setState(next);
    effects.setState(next);
    rider?.setStance(flight.stance);
    const rim = boardPoint(flight, [0, BOARD.deck.top, 0]);
    world.setWake({
      spot: [flight.position[0], flight.position[2]],
      strength: flight.wakeOnSurface,
      velocity: [flight.speed, 0],
      rim: [rim[0], rim[2], rim[1] - surfaceY(flight.surface)],
    });
    ANCHOR_IDS.forEach((id) => anchors[id].position.set(...ANCHOR_PLACES[id](flight)));
  }

  void createRider(resources).then(async (made) => {
    await resources.compile?.(made.root);
    if (disposed) return made.dispose();
    rider = made;
    board.riderMount.add(made.root);
    made.headAnchor.add(riderLabel);
    riderLabel.position.set(0, 0, 0);
    made.setStance(state.flight.stance);
    context.invalidate();
  });

  apply(initial);
  const parts: Readonly<Record<PartId, Object3D>> = {
    ...board.anchors,
    ...world.anchors,
    ...effects.anchors,
    rider: riderLabel,
  };
  const labelAnchors: ReadonlyMap<PartId, Object3D> = new Map(
    PART_IDS.map((id) => [id, parts[id]]),
  );

  return {
    root,
    setState: apply,
    update(deltaSeconds, cameraDistance) {
      world.update(deltaSeconds);
      const boardMoving = board.update(deltaSeconds, cameraDistance);
      const effectsMoving = effects.update(deltaSeconds);
      return boardMoving || effectsMoving;
    },
    labelAnchors: () => labelAnchors,
    anchor: (id) => anchors[id],
    warmUp(compile: Compile) {
      hiddenObjects(root).forEach((object) => void compile(object));
    },
    dispose() {
      disposed = true;
      rider?.dispose();
      effects.dispose();
      board.dispose();
      world.dispose();
      tracker.dispose();
      root.removeFromParent();
    },
  };
}
