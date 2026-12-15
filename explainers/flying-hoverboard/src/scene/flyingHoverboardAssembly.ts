import { Group, Object3D } from 'three';
import type { Steps } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import { ANCHOR_IDS, PART_IDS } from '../ids';
import type { AnchorId, AssemblyState, PartId, Point } from '../ids';
import { BOARD, MOTORS, RIDER, STOPPED_MOTOR, WATER_Y } from '../model';
import type { Assembly, AssemblyResources, Compile } from './assembly';
import { buildBoard } from './parts/board';
import type { BuildContext } from './parts/context';
import { buildEffects } from './parts/effects';
import { createRider } from './parts/riderStandIn';
import type { Rider } from './parts/riderStandIn';
import { buildWorld, skyEnvironment } from './parts/world';
import { applyBoardPose, boardPoint, chaseTargetOf } from './pose';
import { boardRegion, fixedRegion } from './regions';

const HEAD_HEIGHT = RIDER.soleY + RIDER.stature - 0.1;
const SIDE_TOE_Z = Math.max(...MOTORS.map((motor) => motor.z));
const BATTERY_CENTRE_Y = BOARD.deck.top + BOARD.battery.size[1] / 2;
const PLATFORM_TOP = 0;

type AnchorPlacer = (state: AssemblyState) => Point;

const STOPPED = MOTORS[STOPPED_MOTOR];

const ANCHOR_PLACES: Readonly<Record<AnchorId, AnchorPlacer>> = {
  board: ({ flight }) => flight.position,
  rider: ({ flight }) => boardPoint(flight, [0, HEAD_HEIGHT, 0]),
  sideMotorsToe: ({ flight }) => boardPoint(flight, [0, BOARD.propY, SIDE_TOE_Z]),
  stoppedMotor: ({ flight }) => boardPoint(flight, [STOPPED.x, BOARD.propY, STOPPED.z]),
  battery: ({ flight }) => boardPoint(flight, [0, BATTERY_CENTRE_Y, 0]),
  wakeSpot: ({ flight }) => [
    flight.position[0],
    flight.surface === 'water' ? WATER_Y : PLATFORM_TOP,
    flight.position[2],
  ],
};

function boardVelocity(state: AssemblyState): readonly [number, number] {
  return [state.flight.speed, 0];
}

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
    environment: skyEnvironment({ tracker }),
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
  const anchors = new Map<AnchorId, Object3D>(ANCHOR_IDS.map((id) => [id, new Object3D()]));
  anchors.forEach((anchor) => root.add(anchor));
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
    const surfaceY = flight.surface === 'water' ? WATER_Y : PLATFORM_TOP;
    const rim = boardPoint(flight, [0, BOARD.deck.top, 0]);
    world.setWake({
      spot: [flight.position[0], flight.position[2]],
      strength: flight.wakeOnSurface,
      velocity: boardVelocity(next),
      rim: [rim[0], rim[2], rim[1] - surfaceY],
    });
    anchors.forEach((anchor, id) => anchor.position.set(...ANCHOR_PLACES[id](next)));
  }

  void createRider(resources).then((made) => {
    if (disposed) return made.dispose();
    rider = made;
    board.riderMount.add(made.root);
    made.headAnchor.add(riderLabel);
    riderLabel.position.set(0, 0, 0);
    made.setStance(state.flight.stance);
    context.invalidate();
  });

  apply(initial);
  const parts: Partial<Record<PartId, Object3D>> = {
    ...board.anchors,
    ...world.anchors,
    ...effects.anchors,
    rider: riderLabel,
  };
  const labelAnchors: ReadonlyMap<PartId, Object3D> = new Map(
    PART_IDS.map((id) => [id, parts[id] ?? root]),
  );

  return {
    root,
    setState: apply,
    update(deltaSeconds, cameraDistance) {
      world.update(deltaSeconds);
      const boardMoving = board.update(deltaSeconds, cameraDistance);
      const effectsMoving = effects.update(deltaSeconds, cameraDistance);
      return boardMoving || effectsMoving;
    },
    labelAnchors: () => labelAnchors,
    anchor: (id) => anchors.get(id) ?? root,
    region(id) {
      if (id !== 'board') return fixedRegion(id);
      board.root.updateMatrix();
      return boardRegion(board.root.matrix);
    },
    chaseTarget: () => chaseTargetOf(state.flight),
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
