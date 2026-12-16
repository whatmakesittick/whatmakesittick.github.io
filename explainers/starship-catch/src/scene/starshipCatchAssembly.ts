import {
  Box3,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Vector3,
} from 'three';
import type { Steps } from '@core/scene/pacing';
import { STRUCTURE_GROUP } from '@core/scene/materials';
import { regionFromSpec } from '@core/scene/regions';
import { ResourceTracker } from '@core/scene/resources';
import { ANCHOR_IDS, PART_IDS } from '../ids';
import type {
  AnchorId,
  AssemblyState,
  ChaseTarget,
  PartId,
  RegionId,
  VehicleReading,
} from '../ids';
import {
  BEAM_STRIP,
  BOOSTER,
  REGION_SPECS,
  SHIP,
  TOWER,
  VEHICLE_CATCH_HEIGHT,
  VEHICLE_HEIGHT,
  catchPointSpec,
} from '../model/layout';
import type { Assembly, AssemblyResources, Compile } from './assembly';
import { MOUNT_LOOK } from './constants';
import type { PartContext, SceneUnit } from './parts/context';
import { owned, viewInfo } from './parts/context';
import { skyEnvironment } from './parts/environment';
import { buildFlame } from './parts/flame';
import { buildOverlays } from './parts/overlays';
import { buildSite } from './parts/site';
import { buildTower } from './parts/tower';
import { buildVehicles } from './parts/vehicles';
import { EdgeAnchors } from './edgeAnchors';
import { chaseTargetOf, vehicleAxisPoint } from './pose';

type Builder = (context: PartContext) => Steps<SceneUnit>;

const BUILDERS: readonly Builder[] = [
  buildSite,
  buildTower,
  buildVehicles,
  buildFlame,
  buildOverlays,
];
const BEAM_CENTRE_Z = (BEAM_STRIP.inner + BEAM_STRIP.outer) / 2;
const REACH: Readonly<Record<VehicleReading['id'], number>> = {
  booster: BOOSTER.radius + BOOSTER.finSpan,
  ship: SHIP.radius + SHIP.forwardFlaps.span,
};
const PROBE_TRIANGLE = [0, 0, 0, 0, 0, 0, 0, 0, 0];

function vehicleBox(vehicle: VehicleReading): Box3 {
  const box = new Box3();
  box.expandByPoint(new Vector3(...vehicleAxisPoint(vehicle, 0)));
  box.expandByPoint(new Vector3(...vehicleAxisPoint(vehicle, VEHICLE_HEIGHT[vehicle.id])));
  return box.expandByScalar(REACH[vehicle.id]);
}

class StarshipCatchAssembly implements Assembly {
  readonly root = new Group();
  private readonly tracker = new ResourceTracker();
  private readonly anchors = new Map<PartId, Object3D>();
  private readonly points = new Map<AnchorId, Object3D>();
  private readonly units: SceneUnit[] = [];
  private readonly camera = new Vector3();
  private readonly edges = new EdgeAnchors(this.root);
  private readonly resources: AssemblyResources;
  private state: AssemblyState;

  constructor(resources: AssemblyResources, state: AssemblyState) {
    this.resources = resources;
    this.state = state;
    this.root.name = 'starshipCatch';
  }

  *build(): Steps<Assembly> {
    const context: PartContext = {
      ...this.resources,
      tracker: this.tracker,
      environment: skyEnvironment(this.tracker),
      invalidate: () => this.resources.invalidate?.(),
    };
    this.root.add(this.cameraProbe(context));
    ANCHOR_IDS.forEach((id) => {
      const point = new Object3D();
      point.name = `anchor-${id}`;
      this.points.set(id, point);
      this.root.add(point);
    });
    this.points.get('towerTop')?.position.set(TOWER.centre[0], TOWER.height + TOWER.rod, 0);
    this.points.get('mount')?.position.set(0, MOUNT_LOOK.deckTop, 0);
    for (const builder of BUILDERS) {
      yield;
      this.add(yield* builder(context));
    }
    yield;
    this.setState(this.state);
    return this;
  }

  setState(state: AssemblyState): void {
    this.state = state;
    this.units.forEach((unit) => unit.setState(state));
    this.placeAnchors(state);
    this.edges.setVehicle(state.run.vehicle);
    this.edges.setArms(state.run.arms);
    this.edges.update(this.camera);
  }

  update(deltaSeconds: number, cameraDistance: number): boolean {
    const { phase, playing } = this.state;
    const view = viewInfo(cameraDistance, this.camera, phase, playing);
    let moving = this.edges.update(this.camera);
    this.units.forEach((unit) => {
      if (unit.update?.(deltaSeconds, view)) moving = true;
    });
    return moving;
  }

  labelAnchors(): ReadonlyMap<PartId, Object3D> {
    return new Map(
      PART_IDS.map((id) => [id, this.edges.anchors.get(id) ?? this.anchors.get(id) ?? this.root]),
    );
  }

  anchor(id: AnchorId): Object3D {
    return this.points.get(id) ?? this.root;
  }

  region(id: RegionId): Box3 {
    if (id === 'vehicle') return vehicleBox(this.state.run.vehicle);
    if (id === 'catchPoint') return regionFromSpec(catchPointSpec(this.state.run.arms.beamTop));
    return regionFromSpec(REGION_SPECS[id]);
  }

  chaseTarget(): ChaseTarget {
    return chaseTargetOf(this.state.run.vehicle);
  }

  warmUp(compile: Compile): void {
    const hidden: Object3D[] = [];
    this.root.traverse((object) => {
      if (!object.visible) hidden.push(object);
    });
    hidden.forEach((object) => void compile(object));
  }

  dispose(): void {
    this.units.forEach((unit) => unit.dispose?.());
    this.root.removeFromParent();
    this.tracker.dispose();
  }

  private add(unit: SceneUnit): void {
    this.units.push(unit);
    this.root.add(unit.root);
    unit.anchors.forEach((anchor, part) => this.anchors.set(part, anchor));
  }

  private cameraProbe(context: PartContext): Mesh {
    const geometry = this.tracker.track(new BufferGeometry());
    geometry.setAttribute('position', new Float32BufferAttribute(PROBE_TRIANGLE, 3));
    const material = owned(
      context,
      STRUCTURE_GROUP,
      new MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
    );
    const probe = new Mesh(geometry, material);
    probe.name = 'cameraProbe';
    probe.frustumCulled = false;
    probe.onBeforeRender = (_renderer, _scene, camera) => {
      this.camera.setFromMatrixPosition(camera.matrixWorld);
    };
    return probe;
  }

  private placeAnchors({ run }: AssemblyState): void {
    const { vehicle, arms } = run;
    const set = (id: AnchorId, point: readonly [number, number, number]) =>
      this.points.get(id)?.position.set(...point);
    set('vehicle', vehicleAxisPoint(vehicle, VEHICLE_HEIGHT[vehicle.id] / 2));
    set('engines', vehicleAxisPoint(vehicle, 0));
    set('catchPoint', vehicleAxisPoint(vehicle, VEHICLE_CATCH_HEIGHT[vehicle.id]));
    set('beam', [0, arms.beamTop - arms.sled, BEAM_CENTRE_Z]);
  }
}

export function createStarshipCatchAssembly(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  return new StarshipCatchAssembly(resources, state).build();
}
