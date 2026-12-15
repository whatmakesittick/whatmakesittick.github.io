import {
  Box3,
  BoxGeometry,
  CapsuleGeometry,
  CircleGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  SphereGeometry,
} from 'three';
import type { BufferGeometry, Material } from 'three';
import type { Steps } from '@core/scene/pacing';
import { regionFromSpec } from '@core/scene/regions';
import { ANCHOR_IDS, MOTOR_GROUP_PART_IDS, PART_IDS } from '../ids';
import type { AnchorId, AssemblyState, MotorGroupPartId, PartId, Point } from '../ids';
import {
  BOARD,
  GORGE,
  LEG_POSITIONS,
  MOTORS,
  PADS,
  PROP_RADIUS_M,
  REGION_SPECS,
  RIDER,
  STOPPED_MOTOR,
  WATER_Y,
  WEIGHT_ARROW_M,
  totalMassKg,
} from '../model';
import type { Assembly, AssemblyResources } from './assembly';
import { applyBoardPose, boardPoint, chaseTargetOf } from './pose';

const COLORS = {
  deck: '#e9edf0',
  rim: '#3ff0ff',
  carbon: '#1c1e22',
  battery: '#4a4f57',
  rider: '#6f7f99',
  disc: '#9aa7b4',
  stopped: '#ff6b5c',
  arrow: '#ffb25c',
  centre: '#f2d27a',
  water: '#1f3f4f',
  rock: '#6d7480',
  pad: '#a9a49a',
  wake: '#cfe8f0',
} as const;
const SEGMENTS = 16;
const DISC_THICKNESS = 0.01;
const DISC_OPACITY = { min: 0.15, gain: 1.2 } as const;
const RIM_OUTSET = 0.01;
const PAD_THICKNESS = 0.4;
const CLIFF = { depth: 40, height: 140, z: -52 } as const;
const TERRACE = { depth: 30, height: 6, z: 55 } as const;
const BINDING_HEIGHT = 0.06;
const RIDER_RADIUS = 0.2;
const CENTRE_RADIUS = 0.06;
const ARROW_RADIUS = 0.02;
const WAKE_RADIUS = 2.5;
const LIFT_EPSILON = 0.02;
const MIN_SCALE = 1e-3;

interface Parts {
  geometries: BufferGeometry[];
  materials: Material[];
  anchors: Map<PartId, Object3D>;
}

function track<T extends BufferGeometry>(parts: Parts, geometry: T): T {
  parts.geometries.push(geometry);
  return geometry;
}

function material(parts: Parts, color: string, transparent = false): MeshStandardMaterial {
  const made = new MeshStandardMaterial({ color, transparent, roughness: 0.6 });
  parts.materials.push(made);
  return made;
}

function box(parts: Parts, size: Point, color: string, position: Point): Mesh {
  const mesh = new Mesh(track(parts, new BoxGeometry(...size)), material(parts, color));
  mesh.position.set(...position);
  return mesh;
}

function labelled<T extends Object3D>(parts: Parts, id: PartId, object: T): T {
  parts.anchors.set(id, object);
  return object;
}

function buildSite(parts: Parts, root: Group): void {
  const [start, end] = GORGE.extent;
  const length = end - start;
  const middle = (start + end) / 2;
  const water = new Mesh(
    track(parts, new PlaneGeometry(length, GORGE.halfWidth * 2)),
    material(parts, COLORS.water),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(middle, WATER_Y, 0);
  const gorge = new Group();
  gorge.add(
    water,
    box(parts, [length, CLIFF.height, CLIFF.depth], COLORS.rock, [
      middle,
      CLIFF.height / 2,
      CLIFF.z,
    ]),
    box(parts, [length, TERRACE.height, TERRACE.depth], COLORS.rock, [
      middle,
      TERRACE.height / 2,
      TERRACE.z,
    ]),
  );
  root.add(labelled(parts, 'gorge', gorge));
  const pad = (id: PartId, spec: (typeof PADS)[keyof typeof PADS]): Mesh =>
    labelled(
      parts,
      id,
      box(parts, [spec.length, PAD_THICKNESS, spec.width], COLORS.pad, [
        spec.centre[0],
        -PAD_THICKNESS / 2,
        spec.centre[1],
      ]),
    );
  root.add(pad('takeOffPad', PADS.takeOff), pad('landingPlatform', PADS.landing));
}

function buildDeck(parts: Parts, board: Group): void {
  const { deck, lightRim, bindings, battery } = BOARD;
  const thickness = deck.top - deck.underside;
  board.add(
    labelled(
      parts,
      'deck',
      box(parts, [deck.length, thickness, deck.width], COLORS.deck, [
        0,
        deck.underside + thickness / 2,
        0,
      ]),
    ),
  );
  const rim = new Mesh(
    track(
      parts,
      new BoxGeometry(deck.length + RIM_OUTSET, lightRim.height, deck.width + RIM_OUTSET),
    ),
    new MeshBasicMaterial({ color: COLORS.rim }),
  );
  parts.materials.push(rim.material);
  rim.position.y = deck.top - lightRim.belowTop - lightRim.height / 2;
  board.add(labelled(parts, 'lightRim', rim));
  const feet = new Group();
  [1, -1].forEach((side) =>
    feet.add(
      box(parts, [bindings.length, BINDING_HEIGHT, bindings.width], COLORS.carbon, [
        side * bindings.x,
        deck.top + BINDING_HEIGHT / 2,
        0,
      ]),
    ),
  );
  board.add(labelled(parts, 'bindings', feet));
  const [bx, by, bz] = battery.size;
  board.add(
    labelled(parts, 'battery', box(parts, [bx, by, bz], COLORS.battery, [0, deck.top + by / 2, 0])),
  );
  const legs = new Group();
  LEG_POSITIONS.forEach(([x, z]) => {
    const leg = new Mesh(
      track(
        parts,
        new CylinderGeometry(BOARD.legs.radius, BOARD.legs.radius, deck.underside, SEGMENTS),
      ),
      material(parts, COLORS.carbon),
    );
    leg.position.set(x, deck.underside / 2, z);
    legs.add(leg);
  });
  board.add(labelled(parts, 'legs', legs));
  const rider = new Mesh(
    track(parts, new CapsuleGeometry(RIDER_RADIUS, RIDER.stature - 2 * RIDER_RADIUS, 4, SEGMENTS)),
    material(parts, COLORS.rider),
  );
  rider.position.set(0, RIDER.soleY + RIDER.stature / 2, 0);
  board.add(labelled(parts, 'rider', rider));
}

function buildMotors(parts: Parts, board: Group): Mesh[] {
  const groups = new Map<MotorGroupPartId, Group>(
    MOTOR_GROUP_PART_IDS.map((id) => [id, new Group()]),
  );
  const propellers = new Group();
  const controllers = new Group();
  const { motor, controller } = BOARD;
  const discs = MOTORS.map((spec) => {
    const can = new Mesh(
      track(
        parts,
        new CylinderGeometry(
          motor.canRadius,
          motor.canRadius,
          motor.canTop - motor.canBottom,
          SEGMENTS,
        ),
      ),
      material(parts, COLORS.carbon),
    );
    can.position.set(spec.x, (motor.canTop + motor.canBottom) / 2, spec.z);
    groups.get(spec.group)?.add(can);
    controllers.add(
      box(parts, [controller.length, controller.height, controller.width], COLORS.carbon, [
        spec.x,
        controller.bottom + controller.height / 2,
        spec.z,
      ]),
    );
    const disc = new Mesh(
      track(
        parts,
        new CylinderGeometry(PROP_RADIUS_M, PROP_RADIUS_M, DISC_THICKNESS, SEGMENTS * 2),
      ),
      material(parts, COLORS.disc, true),
    );
    disc.position.set(spec.x, BOARD.propY, spec.z);
    propellers.add(disc);
    return disc;
  });
  groups.forEach((group, id) => board.add(labelled(parts, id, group)));
  board.add(labelled(parts, 'propellers', propellers), labelled(parts, 'controllers', controllers));
  const stopped = new Object3D();
  stopped.position.copy(discs[STOPPED_MOTOR].position);
  board.add(labelled(parts, 'stoppedMotor', stopped));
  return discs;
}

export function* createPlaceholderAssembly(
  _resources: AssemblyResources,
  initial: AssemblyState,
): Steps<Assembly> {
  const parts: Parts = { geometries: [], materials: [], anchors: new Map() };
  const root = new Group();
  buildSite(parts, root);
  yield;
  const board = new Group();
  root.add(board);
  buildDeck(parts, board);
  const discs = buildMotors(parts, board);
  const arrow = new Mesh(
    track(parts, new CylinderGeometry(ARROW_RADIUS, ARROW_RADIUS, 1, SEGMENTS)),
    material(parts, COLORS.arrow),
  );
  board.add(labelled(parts, 'forceArrows', arrow));
  const centre = new Mesh(
    track(parts, new SphereGeometry(CENTRE_RADIUS, SEGMENTS, SEGMENTS)),
    material(parts, COLORS.centre),
  );
  board.add(labelled(parts, 'centreOfMass', centre));
  const wake = new Mesh(
    track(parts, new CircleGeometry(WAKE_RADIUS, SEGMENTS * 2)),
    material(parts, COLORS.wake, true),
  );
  wake.rotation.x = -Math.PI / 2;
  root.add(labelled(parts, 'wake', wake));
  yield;
  const anchors = new Map<AnchorId, Object3D>(ANCHOR_IDS.map((id) => [id, new Object3D()]));
  anchors.forEach((anchor) => root.add(anchor));
  let state = initial;

  function apply(next: AssemblyState): void {
    state = next;
    const { flight, view } = next;
    applyBoardPose(board, flight);
    discs.forEach((disc, index) => {
      const share = flight.motorShares[index];
      const shown = disc.material as MeshStandardMaterial;
      shown.opacity = Math.min(1, DISC_OPACITY.min + DISC_OPACITY.gain * share);
      shown.color.set(index === flight.stopped ? COLORS.stopped : COLORS.disc);
    });
    const thrustRatio = flight.thrustN / Math.max(flight.maxThrustN, 1);
    arrow.scale.set(1, Math.max(thrustRatio * WEIGHT_ARROW_M * 2, MIN_SCALE), 1);
    arrow.position.set(0, BOARD.propY + arrow.scale.y / 2, 0);
    arrow.visible = view.forces;
    const share = next.riderKg / totalMassKg(next.riderKg);
    centre.position.set(
      flight.riderShift[0] * share,
      flight.comHeight,
      flight.riderShift[1] * share,
    );
    centre.visible = view.centreOfMass;
    const surfaceY = flight.surface === 'water' ? WATER_Y : 0;
    wake.position.set(flight.position[0], surfaceY + LIFT_EPSILON, 0);
    (wake.material as MeshStandardMaterial).opacity = flight.wakeOnSurface;
    wake.visible = flight.wakeOnSurface > 0 || view.airflow;
    anchors.get('board')?.position.set(...flight.position);
    anchors.get('rider')?.position.set(...boardPoint(flight, [0, RIDER.soleY + RIDER.stature, 0]));
    const toe = MOTORS.filter((motor) => motor.group === 'sideMotors' && motor.z > 0);
    anchors.get('sideMotorsToe')?.position.set(...boardPoint(flight, [0, BOARD.propY, toe[0].z]));
    const stoppedSpec = MOTORS[STOPPED_MOTOR];
    anchors
      .get('stoppedMotor')
      ?.position.set(...boardPoint(flight, [stoppedSpec.x, BOARD.propY, stoppedSpec.z]));
    anchors
      .get('battery')
      ?.position.set(...boardPoint(flight, [0, BOARD.deck.top + BOARD.battery.size[1] / 2, 0]));
    anchors.get('wakeSpot')?.position.set(flight.position[0], surfaceY, 0);
  }

  apply(initial);
  const labelAnchors: ReadonlyMap<PartId, Object3D> = new Map(
    PART_IDS.map((id) => [id, parts.anchors.get(id) ?? root]),
  );

  return {
    root,
    setState: apply,
    update: () =>
      state.flight.propRevPerSecond.some((rate) => rate > 0) || state.flight.wakeOnSurface > 0,
    labelAnchors: () => labelAnchors,
    anchor: (id) => anchors.get(id) ?? root,
    region(id) {
      if (id === 'board') return new Box3().setFromObject(board);
      return regionFromSpec(REGION_SPECS[id]);
    },
    chaseTarget: () => chaseTargetOf(state.flight),
    dispose() {
      parts.geometries.forEach((geometry) => geometry.dispose());
      parts.materials.forEach((made) => made.dispose());
    },
  };
}
