import { Group, Object3D } from 'three';
import type { Steps } from '@core/scene/pacing';
import { regionFromSpec } from '@core/scene/regions';
import { ResourceTracker } from '@core/scene/resources';
import { PART_IDS } from '../ids';
import type { AssemblyState, PartId } from '../ids';
import { BEAM_STRIP, SITE_BOUNDS } from '../model/layout';
import type { Assembly, AssemblyResources, Compile } from './assembly';
import type { PartContext, SceneUnit } from './parts/context';
import { skyEnvironment } from './parts/environment';
import { buildFlame } from './parts/flame';
import { buildOverlays } from './parts/overlays';
import { buildSite } from './parts/site';
import { buildTower } from './parts/tower';
import { buildVehicles } from './parts/vehicles';
import { EdgeAnchors } from './edgeAnchors';

type Builder = (context: PartContext) => Steps<SceneUnit>;

const BUILDERS: readonly Builder[] = [
  buildSite,
  buildTower,
  buildVehicles,
  buildFlame,
  buildOverlays,
];
const BEAM_CENTRE_Z = (BEAM_STRIP.inner + BEAM_STRIP.outer) / 2;

class StarshipCatchAssembly implements Assembly {
  readonly root = new Group();
  readonly beam = new Object3D();
  readonly bounds = regionFromSpec(SITE_BOUNDS);
  private readonly tracker = new ResourceTracker();
  private readonly anchors = new Map<PartId, Object3D>();
  private readonly units: SceneUnit[] = [];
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
    this.root.add(this.beam);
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
    const { vehicle, arms } = state.run;
    this.beam.position.set(0, arms.beamTop - arms.sled, BEAM_CENTRE_Z);
    this.edges.setVehicle(vehicle);
    this.edges.setArms(arms);
    this.edges.update(this.resources.camera);
  }

  update(deltaSeconds: number): boolean {
    const { camera } = this.resources;
    const view = { camera, seconds: this.state.phase, playing: this.state.playing };
    let moving = this.edges.update(camera);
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
}

export function createStarshipCatchAssembly(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  return new StarshipCatchAssembly(resources, state).build();
}
