import { Box3, Group, Object3D, Vector3 } from 'three';
import type { Steps } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import { ANCHOR_IDS, PART_IDS } from '../ids';
import type { AnchorId, AssemblyState, PartId, RegionId, RunReading } from '../ids';
import { BACKUP, KEY_INDEX, anchorPoint, segmentCentre } from '../model/layout';
import type { Assembly, AssemblyResources, Compile } from './assembly';
import { buildBuild } from './parts/build';
import type { PartContext, SceneUnit } from './parts/context';
import { applyEnvironment, tunnelEnvironment } from './parts/environment';
import { buildLights } from './parts/lights';
import { applyPitSun } from './parts/lights/pitSun';
import { buildShaft } from './parts/shaft';
import { buildShield } from './parts/shield';
import { buildWorld } from './parts/world';
import { regionOf } from './regions';

type Builder = (context: PartContext) => Steps<SceneUnit>;

const BUILDERS: readonly Builder[] = [buildShield, buildBuild, buildWorld, buildShaft, buildLights];
const MACHINE_HALF_WIDTH_M = 8;
const MACHINE_FRONT_M = 1;

class TunnelBoringMachineAssembly implements Assembly {
  readonly root = new Group();
  readonly bounds = new Box3(
    new Vector3(-MACHINE_HALF_WIDTH_M, -MACHINE_HALF_WIDTH_M, BACKUP.end),
    new Vector3(MACHINE_HALF_WIDTH_M, MACHINE_HALF_WIDTH_M, MACHINE_FRONT_M),
  );
  private readonly tracker = new ResourceTracker();
  private readonly partAnchors = new Map<PartId, Object3D>();
  private readonly anchors = new Map<AnchorId, Object3D>();
  private readonly units: SceneUnit[] = [];
  private readonly resources: AssemblyResources;
  private state: AssemblyState;
  private cameraDistance = 0;

  constructor(resources: AssemblyResources, state: AssemblyState) {
    this.resources = resources;
    this.state = state;
    this.root.name = 'tunnelBoringMachine';
    ANCHOR_IDS.forEach((id) => {
      const anchor = new Object3D();
      anchor.name = `anchor-${id}`;
      this.root.add(anchor);
      this.anchors.set(id, anchor);
    });
  }

  *build(): Steps<Assembly> {
    const context: PartContext = {
      ...this.resources,
      tracker: this.tracker,
      environment: tunnelEnvironment(this.tracker),
      invalidate: () => this.resources.invalidate?.(),
      software: this.resources.software ?? false,
    };
    for (const builder of BUILDERS) {
      yield;
      this.add(yield* builder(context));
    }
    yield;
    applyEnvironment(this.root, context.environment);
    applyPitSun(this.root);
    this.setState(this.state);
    return this;
  }

  setState(state: AssemblyState): void {
    this.state = state;
    this.units.forEach((unit) => unit.setState(state));
    this.placeAnchors(state.run);
  }

  update(deltaSeconds: number, cameraDistance: number): boolean {
    this.cameraDistance = cameraDistance;
    const view = {
      camera: this.resources.camera,
      cameraDistance: this.cameraDistance,
      seconds: this.state.phase,
      playing: this.state.playing,
    };
    let moving = false;
    this.units.forEach((unit) => {
      if (unit.update?.(deltaSeconds, view)) moving = true;
    });
    return moving;
  }

  labelAnchors(): ReadonlyMap<PartId, Object3D> {
    return new Map(PART_IDS.map((id) => [id, this.partAnchors.get(id) ?? this.root]));
  }

  anchor(id: AnchorId): Object3D {
    const anchor = this.anchors.get(id);
    if (!anchor) throw new Error(`Missing anchor ${id}`);
    return anchor;
  }

  region(id: RegionId): Box3 {
    return regionOf(id, this.state.run);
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
    unit.anchors.forEach((anchor, part) => this.partAnchors.set(part, anchor));
  }

  private placeAnchors(run: RunReading): void {
    ANCHOR_IDS.forEach((id) => {
      const point =
        id === 'key' ? segmentCentre(run.segments[KEY_INDEX]) : anchorPoint(id, run.distance);
      this.anchors.get(id)?.position.set(...point);
    });
  }
}

export function createTunnelBoringMachineAssembly(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  return new TunnelBoringMachineAssembly(resources, state).build();
}
