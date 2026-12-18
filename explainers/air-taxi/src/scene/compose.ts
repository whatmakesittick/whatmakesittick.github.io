import { Box3, Group, Object3D, Vector3 } from 'three';
import { ResourceTracker } from '@core/scene/resources';
import type { Steps } from '@core/scene/pacing';
import type { Scheme } from '@core/theme';
import type { AnchorId, AssemblyState, FlightReading, PartId, Point, RegionId } from '../ids';
import { GROUND_Y, TIP_POD, WING } from '../model/layout';
import { PROPELLER_RADIUS_M } from '../model/scale';
import { SUN_POSITIONS, sunDirection } from '../theme';
import type { Assembly, AssemblyResources } from './assembly';
import type { PartContext } from './parts/context';
import type { EffectSources, PartBuilders } from './parts/types';
import { AircraftLabelAnchors } from './labelAnchors';
import { aircraftPosition, discFrames } from './pose';

const BODY_BOUNDS = { minX: -3.5, maxX: 2.95, maxY: 0.75 } as const;
const FORCE_REACH_M = 4.6;
const FORCE_COLUMN_BOX: readonly [Point, Point] = [
  [-1, -FORCE_REACH_M, -1],
  [2.6, FORCE_REACH_M, 1],
];
const LINKAGE_BOX: readonly [Point, Point] = [
  [-0.4, -0.55, -0.45],
  [1.0, 0.75, 0.45],
];
const TIP_POD_REACH_M = PROPELLER_RADIUS_M + 0.2;
const PAD_REACH_M = 25;
const PAD_VIEW_LIFT_M = 1.2;

const PAD_VIEW_RISE = new Vector3(0, PAD_VIEW_LIFT_M, 0);

function noop(): void {}

function discBox(box: Box3, centre: Point, axis: Point): void {
  const reach = axis.map(
    (component) => PROPELLER_RADIUS_M * Math.sqrt(Math.max(0, 1 - component * component)),
  );
  box.expandByPoint(new Vector3(centre[0] - reach[0], centre[1] - reach[1], centre[2] - reach[2]));
  box.expandByPoint(new Vector3(centre[0] + reach[0], centre[1] + reach[1], centre[2] + reach[2]));
}

function aircraftBox(flight: FlightReading): Box3 {
  const span = WING.tipZ + TIP_POD.radius;
  const box = new Box3(
    new Vector3(BODY_BOUNDS.minX, GROUND_Y, -span),
    new Vector3(BODY_BOUNDS.maxX, BODY_BOUNDS.maxY, span),
  );
  discFrames(flight).forEach(({ centre, axis }) => discBox(box, centre, axis));
  return box.translate(new Vector3(...aircraftPosition(flight)));
}

function boxAround(centre: Vector3, [low, high]: readonly [Point, Point]): Box3 {
  return new Box3(
    centre.clone().add(new Vector3(...low)),
    centre.clone().add(new Vector3(...high)),
  );
}

function withForces(box: Box3, flight: FlightReading): Box3 {
  return box.union(boxAround(new Vector3(...aircraftPosition(flight)), FORCE_COLUMN_BOX));
}

function cube(centre: Vector3, reach: number): Box3 {
  return boxAround(centre, [
    [-reach, -reach, -reach],
    [reach, reach, reach],
  ]);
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
  const root = new Group();
  const aircraft = new Group();
  const world = yield* builders.world(context);
  yield;
  const airframe = yield* builders.airframe(context);
  yield;
  const propulsion = yield* builders.propulsion(context);
  yield;
  const sun = new Vector3(...sunDirection(SUN_POSITIONS[initial.scheme]));
  const sources: EffectSources = {
    discFrames: () => propulsion.discFrames(),
    surfaceAt: (x, z) => world.surfaceAt(x, z),
    groundHeightAt: (x, z) => world.groundHeightAt(x, z),
    aircraftMatrix: () => aircraft.matrixWorld,
    sunDirection: () => sun,
  };
  const effects = yield* builders.effects(context, sources);
  const aircraftAnchor = new Object3D();
  const labelAnchors = new AircraftLabelAnchors(initial.flight);
  aircraft.add(
    airframe.group,
    propulsion.group,
    effects.forcesGroup,
    aircraftAnchor,
    labelAnchors.group,
  );
  root.add(world.group, effects.worldGroup, aircraft);
  const labels = new Map<PartId, Object3D>([
    ...world.labels,
    ...effects.labels,
    ...labelAnchors.labels,
  ]);
  const placeLabels = (): void =>
    labelAnchors.place(state.flight, state.view, resources.camera.z, aircraft.position.z);
  const anchors: Record<AnchorId, Object3D> = {
    aircraft: aircraftAnchor,
    rightLinkage: propulsion.rightLinkage,
    rightTipPod: propulsion.rightTipPod,
    vdxDeck: world.vdxDeck,
    vmrDeck: world.vmrDeck,
  };
  let state = initial;
  let scheme: Scheme = initial.scheme;

  const setState = (next: AssemblyState): void => {
    state = next;
    aircraft.position.set(...aircraftPosition(next.flight));
    aircraft.updateMatrixWorld(true);
    if (next.scheme !== scheme) {
      scheme = next.scheme;
      sun.set(...sunDirection(SUN_POSITIONS[scheme]));
      airframe.setScheme(scheme);
      world.setScheme(scheme);
    }
    airframe.update(next.flight, next.view);
    placeLabels();
  };

  const worldPoint = (object: Object3D): Vector3 => {
    root.updateMatrixWorld(true);
    return object.getWorldPosition(new Vector3());
  };

  const region = (id: RegionId): Box3 => {
    if (id === 'padView') return aircraftBox(state.flight).translate(PAD_VIEW_RISE);
    if (id === 'aircraft' || id === 'forceColumn') {
      const box = aircraftBox(state.flight);
      return id === 'forceColumn' || state.view.forces ? withForces(box, state.flight) : box;
    }
    if (id === 'linkage') return boxAround(worldPoint(anchors.rightLinkage), LINKAGE_BOX);
    if (id === 'tipPod') return cube(worldPoint(anchors.rightTipPod), TIP_POD_REACH_M);
    return cube(worldPoint(id === 'vdx' ? anchors.vdxDeck : anchors.vmrDeck), PAD_REACH_M);
  };

  setState(initial);
  return {
    root,
    setState,
    update(deltaSeconds) {
      placeLabels();
      const moving = [
        propulsion.update(state.flight, state.view, deltaSeconds, state.playing),
        world.update(resources.camera, state.flight, deltaSeconds),
        effects.update(state.flight, state.view, deltaSeconds, state.playing),
      ];
      return state.playing || moving.some(Boolean);
    },
    labelAnchors: () => labels,
    anchor: (id) => anchors[id],
    region,
    chaseTarget: () => ({ position: aircraftPosition(state.flight), heading: 0 }),
    floorAt: (x, z) => world.groundHeightAt(x, z),
    dispose() {
      [airframe, propulsion, world, effects].forEach((part) => part.dispose());
      tracker.dispose();
    },
  };
}
