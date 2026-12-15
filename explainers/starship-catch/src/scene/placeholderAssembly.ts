import {
  Box3,
  BoxGeometry,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
} from 'three';
import type { Material } from 'three';
import { FULL_TURN } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { regionFromSpec } from '@core/scene/regions';
import { ANCHOR_IDS, PART_IDS } from '../ids';
import type { AnchorId, AssemblyState, PartId, Point, VehicleId } from '../ids';
import {
  ARMS,
  BEAM_STRIP,
  BOOSTER,
  CARRIAGE,
  MOUNT,
  ORBIT,
  ORBIT_END_S,
  REGION_SPECS,
  SHIP,
  TOWER,
  armAngle,
  catchPointSpec,
  CYCLE_SECONDS,
  ENGINE_RINGS,
  SHIP_SEA_LEVEL_ENGINES,
  runAt,
} from '../model';
import type { AssemblyResources, Assembly } from './assembly';
import { applyVehiclePose, chaseTargetOf, vehicleAxisPoint } from './pose';

const SIDES = [1, -1] as const;
const RADIAL_SEGMENTS = 24;
const GROUND_SIZE = 1800;
const FIN_AZIMUTHS = [Math.PI / 2, -Math.PI / 2, 0] as const;
const CATCH_AZIMUTHS = [Math.PI / 2, -Math.PI / 2] as const;
const PLUME_LENGTH_PER_ENGINE = 6;
const PLUME_RADIUS = 3;
const ENGINE_DISC_RADIUS = 0.6;
const ENGINE_DISC_HEIGHT = 0.4;
const ARROW_RADIUS = 0.6;
const ARROW_LENGTH_PER_WEIGHT = 0.3;
const PATH_STEP_S = 0.5;
const FLAP_THICKNESS = 0.4;
const TILE_DEPTH = 0.3;
const BEAM_HEIGHT = 0.6;
const ENGINE_SEGMENTS = 12;
const ARROW_SEGMENTS = 8;
const TILE_WIDTH_SHARE = 1.4;
const BEAM_CENTRE_Z = (BEAM_STRIP.inner + BEAM_STRIP.outer) / 2;

const COLORS = {
  steel: 0xc9ccd1,
  tower: 0x2b2d31,
  ground: 0x8a7a5c,
  mount: 0x8d8f93,
  flame: 0xffb25c,
  tile: 0x17181b,
  overlay: 0xf2d27a,
} as const;

interface Parts {
  readonly anchors: Map<PartId, Object3D>;
  readonly geometries: BufferGeometry[];
  readonly materials: Material[];
}

function track<T extends BufferGeometry>(parts: Parts, geometry: T): T {
  parts.geometries.push(geometry);
  return geometry;
}

function material(parts: Parts, color: number, basic = false): Material {
  const made = basic ? new MeshBasicMaterial({ color }) : new MeshStandardMaterial({ color });
  parts.materials.push(made);
  return made;
}

function box(parts: Parts, size: Point, color: number, at: Point): Mesh {
  const mesh = new Mesh(track(parts, new BoxGeometry(...size)), material(parts, color));
  mesh.position.set(...at);
  return mesh;
}

function radial(azimuth: number, radius: number, height: number): Point {
  return [radius * Math.cos(azimuth), height, radius * Math.sin(azimuth)];
}

function labelled(parts: Parts, id: PartId, object: Object3D): Object3D {
  parts.anchors.set(id, object);
  return object;
}

function hull(parts: Parts, height: number, id: PartId): Mesh {
  const geometry = track(
    parts,
    new CylinderGeometry(BOOSTER.radius, BOOSTER.radius, height, RADIAL_SEGMENTS),
  );
  const mesh = new Mesh(geometry, material(parts, COLORS.steel));
  mesh.position.y = height / 2;
  labelled(parts, id, mesh);
  return mesh;
}

function engineDiscs(parts: Parts, radii: readonly Point[], id: PartId): Group {
  const group = new Group();
  const geometry = track(
    parts,
    new CylinderGeometry(
      ENGINE_DISC_RADIUS,
      ENGINE_DISC_RADIUS,
      ENGINE_DISC_HEIGHT,
      ENGINE_SEGMENTS,
    ),
  );
  const glow = material(parts, COLORS.flame, true);
  radii.forEach((at) => {
    const disc = new Mesh(geometry, glow);
    disc.position.set(...at);
    group.add(disc);
  });
  labelled(parts, id, group);
  return group;
}

function ring(count: number, radius: number): Point[] {
  return Array.from({ length: count }, (_, index) =>
    radial((index * FULL_TURN) / count, radius, 0),
  );
}

function boosterEngineLayout(): Point[] {
  return ENGINE_RINGS.flatMap(({ count, radius }) => ring(count, radius));
}

function shipEngineLayout(): Point[] {
  return ring(SHIP_SEA_LEVEL_ENGINES, SHIP.seaLevelRadius);
}

function plume(parts: Parts, id: PartId): Mesh {
  const geometry = track(parts, new ConeGeometry(PLUME_RADIUS, 1, RADIAL_SEGMENTS));
  geometry.rotateX(Math.PI);
  geometry.translate(0, -0.5, 0);
  const mesh = new Mesh(geometry, material(parts, COLORS.flame, true));
  labelled(parts, id, mesh);
  return mesh;
}

function buildBooster(parts: Parts): Group {
  const group = new Group();
  group.add(hull(parts, BOOSTER.height, 'booster'));
  const fins = new Group();
  FIN_AZIMUTHS.forEach((azimuth) => {
    const fin = box(
      parts,
      [BOOSTER.finSpan, BOOSTER.finDepth, BOOSTER.finWidth],
      COLORS.tower,
      radial(azimuth, BOOSTER.radius + BOOSTER.finSpan / 2, BOOSTER.finHinge),
    );
    fin.rotation.y = -azimuth;
    fins.add(fin);
  });
  group.add(labelled(parts, 'gridFins', fins));
  const blocks = new Group();
  const { inner, outer, width } = BOOSTER.catchBlock;
  const blockHeight = BOOSTER.finHinge - BOOSTER.finDepth / 2 - BOOSTER.catchHeight;
  CATCH_AZIMUTHS.forEach((azimuth) => {
    const block = box(
      parts,
      [outer - inner, blockHeight, width],
      COLORS.mount,
      radial(azimuth, (inner + outer) / 2, BOOSTER.catchHeight + blockHeight / 2),
    );
    block.rotation.y = -azimuth;
    blocks.add(block);
  });
  group.add(labelled(parts, 'boosterCatchPoints', blocks));
  group.add(engineDiscs(parts, boosterEngineLayout(), 'boosterEngines'));
  return group;
}

function buildShip(parts: Parts): Group {
  const group = new Group();
  group.add(hull(parts, SHIP.height, 'ship'));
  const flaps = new Group();
  [SHIP.forwardFlaps, SHIP.aftFlaps].forEach(({ bottom, top, stowedReach }) =>
    CATCH_AZIMUTHS.forEach((azimuth) => {
      const flap = box(
        parts,
        [stowedReach, top - bottom, FLAP_THICKNESS],
        COLORS.tile,
        radial(azimuth, SHIP.radius + stowedReach / 2, (top + bottom) / 2),
      );
      flap.rotation.y = -azimuth;
      flaps.add(flap);
    }),
  );
  group.add(labelled(parts, 'shipFlaps', flaps));
  const tiles = box(parts, [TILE_DEPTH, SHIP.height, SHIP.radius * TILE_WIDTH_SHARE], COLORS.tile, [
    SHIP.radius,
    SHIP.height / 2,
    0,
  ]);
  group.add(labelled(parts, 'heatShield', tiles));
  const fittings = new Group();
  const { inner, outer, width } = SHIP.fitting;
  CATCH_AZIMUTHS.forEach((azimuth) => {
    const fitting = box(
      parts,
      [outer - inner, width, width],
      COLORS.mount,
      radial(azimuth, (inner + outer) / 2, SHIP.catchHeight + width / 2),
    );
    fitting.rotation.y = -azimuth;
    fittings.add(fitting);
  });
  group.add(labelled(parts, 'shipCatchPoints', fittings));
  group.add(engineDiscs(parts, shipEngineLayout(), 'shipEngines'));
  return group;
}

function buildArm(parts: Parts, side: 1 | -1): Group {
  const pivot = new Group();
  pivot.position.set(ARMS.hingeX, 0, side * ARMS.hingeZ);
  pivot.add(
    box(parts, [ARMS.length, ARMS.depth, ARMS.width], COLORS.tower, [
      ARMS.length / 2,
      -ARMS.depth / 2,
      0,
    ]),
  );
  return pivot;
}

function buildBeam(parts: Parts, side: 1 | -1): Mesh {
  const inner = ARMS.width / 2;
  return box(parts, [ARMS.length, BEAM_HEIGHT, ARMS.beamWidth], COLORS.mount, [
    ARMS.length / 2,
    -BEAM_HEIGHT / 2,
    -side * (inner - ARMS.beamWidth / 2),
  ]);
}

function pathLine(parts: Parts, from: number, to: number): Line {
  const points: number[] = [];
  for (let phase = from; phase < to; phase += PATH_STEP_S) {
    const { vehicle } = runAt(phase);
    points.push(...vehicleAxisPoint(vehicle, 0));
  }
  const geometry = track(parts, new BufferGeometry());
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  const lineMaterial = new LineBasicMaterial({ color: COLORS.overlay });
  parts.materials.push(lineMaterial);
  return new Line(geometry, lineMaterial);
}

export function* createPlaceholderAssembly(
  _resources: AssemblyResources,
  initial: AssemblyState,
): Steps<Assembly> {
  const parts: Parts = { anchors: new Map(), geometries: [], materials: [] };
  const root = new Group();
  const ground = new Mesh(
    track(parts, new PlaneGeometry(GROUND_SIZE, GROUND_SIZE)),
    material(parts, COLORS.ground),
  );
  ground.rotation.x = -Math.PI / 2;
  root.add(labelled(parts, 'site', ground));
  const [towerX] = TOWER.centre;
  const tower = box(parts, [TOWER.width, TOWER.height, TOWER.width], COLORS.tower, [
    towerX,
    TOWER.height / 2,
    0,
  ]);
  root.add(labelled(parts, 'tower', tower));
  root.add(
    labelled(
      parts,
      'launchMount',
      box(parts, [MOUNT.ringDiameter, MOUNT.deckTop, MOUNT.ringDiameter], COLORS.mount, [
        0,
        MOUNT.deckTop / 2,
        0,
      ]),
    ),
  );
  yield;
  const carriage = new Group();
  carriage.add(
    box(parts, [CARRIAGE.depth, CARRIAGE.height, CARRIAGE.width], COLORS.tower, [
      TOWER.frontX + CARRIAGE.depth / 2,
      -CARRIAGE.height / 2,
      0,
    ]),
  );
  root.add(labelled(parts, 'carriage', carriage));
  const arms = SIDES.map((side) => buildArm(parts, side));
  const beams = SIDES.map((side, index) => {
    const beam = buildBeam(parts, side);
    arms[index].add(beam);
    return beam;
  });
  arms.forEach((arm) => carriage.add(arm));
  parts.anchors.set('arms', arms[0]);
  parts.anchors.set('catchBeams', beams[0]);
  yield;
  const vehicles: Record<VehicleId, Group> = {
    booster: buildBooster(parts),
    ship: buildShip(parts),
  };
  root.add(vehicles.booster, vehicles.ship);
  const flame = plume(parts, 'plume');
  root.add(flame);
  const arrow = new Mesh(
    track(parts, new CylinderGeometry(ARROW_RADIUS, ARROW_RADIUS, 1, ARROW_SEGMENTS)),
    material(parts, COLORS.overlay, true),
  );
  root.add(labelled(parts, 'forceArrows', arrow));
  const paths: Record<VehicleId, Line> = {
    booster: pathLine(parts, 0, ORBIT.start),
    ship: pathLine(parts, ORBIT_END_S, CYCLE_SECONDS),
  };
  root.add(paths.booster, paths.ship);
  parts.anchors.set('path', paths.booster);
  yield;
  const anchors = new Map<AnchorId, Object3D>(ANCHOR_IDS.map((id) => [id, new Object3D()]));
  anchors.forEach((anchor) => root.add(anchor));
  anchors.get('towerTop')?.position.set(towerX, TOWER.height + TOWER.rod, 0);
  anchors.get('mount')?.position.set(0, MOUNT.deckTop, 0);
  let state = initial;

  function apply(next: AssemblyState): void {
    state = next;
    const { vehicle, arms: reading, forces } = next.run;
    (['booster', 'ship'] as const).forEach((id) => {
      applyVehiclePose(vehicles[id], vehicle);
      vehicles[id].visible = vehicle.visible && vehicle.id === id;
      paths[id].visible = next.view.path && vehicle.id === id;
    });
    carriage.position.y = reading.beamTop;
    arms.forEach((arm, index) => {
      arm.rotation.y = -SIDES[index] * armAngle(reading.open);
    });
    const base = vehicleAxisPoint(vehicle, 0);
    flame.position.set(...base);
    flame.rotation.z = vehicle.tilt;
    flame.scale.set(1, Math.max(vehicle.enginesLit * PLUME_LENGTH_PER_ENGINE, 1e-3), 1);
    flame.visible = vehicle.visible && vehicle.enginesLit > 0;
    const centre = vehicleAxisPoint(
      vehicle,
      vehicle.id === 'booster' ? BOOSTER.height / 2 : SHIP.height / 2,
    );
    arrow.position.set(...centre);
    arrow.scale.set(
      1,
      Math.max(forces.air + forces.engines, forces.weight) *
        ARROW_LENGTH_PER_WEIGHT *
        (vehicle.id === 'booster' ? BOOSTER.height : SHIP.height),
      1,
    );
    arrow.visible = next.view.forces && vehicle.visible;
    anchors.get('vehicle')?.position.set(...centre);
    anchors.get('engines')?.position.set(...base);
    anchors
      .get('catchPoint')
      ?.position.set(
        ...vehicleAxisPoint(
          vehicle,
          vehicle.id === 'booster' ? BOOSTER.catchHeight : SHIP.catchHeight,
        ),
      );
    anchors.get('beam')?.position.set(0, reading.beamTop - reading.sled, BEAM_CENTRE_Z);
  }

  apply(initial);
  const labelAnchors: ReadonlyMap<PartId, Object3D> = new Map(
    PART_IDS.map((id) => [id, parts.anchors.get(id) ?? root]),
  );

  return {
    root,
    setState: apply,
    update: () => state.run.vehicle.enginesLit > 0,
    labelAnchors: () => labelAnchors,
    anchor: (id) => anchors.get(id) ?? root,
    region(id) {
      if (id === 'vehicle') return new Box3().setFromObject(vehicles[state.run.vehicle.id]);
      if (id === 'catchPoint') return regionFromSpec(catchPointSpec(state.run.arms.beamTop));
      return regionFromSpec(REGION_SPECS[id]);
    },
    chaseTarget: () => chaseTargetOf(state.run.vehicle),
    dispose() {
      parts.geometries.forEach((geometry) => geometry.dispose());
      parts.materials.forEach((made) => made.dispose());
    },
  };
}
