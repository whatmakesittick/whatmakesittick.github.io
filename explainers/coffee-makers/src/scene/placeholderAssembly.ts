import { BoxGeometry, Group, Mesh } from 'three';
import type { Box3, BufferGeometry, Material, Object3D } from 'three';
import { box } from '@core/scene/geometry/box';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { MaterialFinish } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import { anchorAt } from '@core/scene/parts';
import { regionFromSpec } from '@core/scene/regions';
import type { RegionSpec } from '@core/scene/regions';
import { ResourceTracker } from '@core/scene/resources';
import { MACHINE_IDS, MACHINE_NAME_PARTS, MACHINE_PARTS } from '../ids';
import type { AssemblyState, MachineId, PartId, RegionId } from '../ids';
import {
  COUNTER,
  FOOTPRINTS,
  MACHINE_ORIGINS,
  PART_POSITIONS,
  REGION_SPECS,
} from '../model/layout';
import { THEME } from '../theme';
import type { Assembly, AssemblyResources } from './assembly';

interface Liquid {
  machine: MachineId;
  part: PartId;
  bounds: RegionSpec;
  finish: MaterialFinish;
  share(state: AssemblyState): number;
}

const PART_MARKER_SIZE = 0.012;
const MIN_LEVEL_SCALE = 0.001;
const SHELL_OPACITY = 0.18;
const LIQUID_OPACITY = 0.7;

const COUNTER_FINISH: MaterialFinish = { color: THEME.counter, roughness: 0.8 };
const WALL_FINISH: MaterialFinish = { color: THEME.wall, roughness: 0.95 };
const SHELL_FINISH: MaterialFinish = {
  color: THEME.metal,
  transparent: true,
  opacity: SHELL_OPACITY,
  depthWrite: false,
};
const MARKER_FINISH: MaterialFinish = { color: THEME.metalLight, roughness: 0.5 };
const WATER_FINISH: MaterialFinish = {
  color: THEME.coldWater,
  transparent: true,
  opacity: LIQUID_OPACITY,
};
const COFFEE_FINISH: MaterialFinish = {
  color: THEME.coffee,
  transparent: true,
  opacity: LIQUID_OPACITY,
};

const LIQUIDS: readonly Liquid[] = [
  {
    machine: 'moka',
    part: 'mokaBoiler',
    bounds: { x: [-0.035, 0.035], y: [0.053, 0.088], z: [-0.03, 0] },
    finish: WATER_FINISH,
    share: (state) => state.moka.boilerWater,
  },
  {
    machine: 'moka',
    part: 'mokaTopChamber',
    bounds: { x: [-0.035, 0.035], y: [0.124, 0.17], z: [-0.03, 0] },
    finish: COFFEE_FINISH,
    share: (state) => state.moka.topCoffee,
  },
  {
    machine: 'drip',
    part: 'dripReservoir',
    bounds: { x: [-0.125, -0.065], y: [0.07, 0.2], z: [-0.08, 0] },
    finish: WATER_FINISH,
    share: (state) => state.drip.reservoirWater,
  },
  {
    machine: 'drip',
    part: 'dripCarafe',
    bounds: { x: [0, 0.1], y: [0.065, 0.13], z: [-0.05, 0] },
    finish: COFFEE_FINISH,
    share: (state) => state.drip.carafeCoffee,
  },
  {
    machine: 'espresso',
    part: 'espressoCup',
    bounds: { x: [-0.095, -0.045], y: [0.04, 0.085], z: [-0.025, 0] },
    finish: COFFEE_FINISH,
    share: (state) => state.espresso.cupCoffee,
  },
];

function boundsOf({ x, y, z }: RegionSpec) {
  return { minX: x[0], maxX: x[1], minY: y[0], maxY: y[1], minZ: z[0], maxZ: z[1] };
}

function levelGeometry(bounds: RegionSpec): BufferGeometry {
  return box({ ...boundsOf(bounds), minY: 0, maxY: bounds.y[1] - bounds.y[0] });
}

class PlaceholderAssembly implements Assembly {
  readonly root = new Group();
  private readonly tracker = new ResourceTracker();
  private readonly machines = new Map<MachineId, Group>();
  private readonly anchors = new Map<PartId, Object3D>();
  private readonly levels = new Map<Liquid, Mesh>();
  private readonly resources: AssemblyResources;

  constructor(resources: AssemblyResources) {
    this.resources = resources;
  }

  *build(state: AssemblyState): Steps<Assembly> {
    this.addRoom();
    for (const machine of MACHINE_IDS) {
      yield;
      this.addMachine(machine);
    }
    LIQUIDS.forEach((liquid) => this.addLiquid(liquid));
    this.setState(state);
    return this;
  }

  setState(state: AssemblyState): void {
    this.levels.forEach((mesh, liquid) => {
      const share = liquid.share(state);
      mesh.visible = share > 0;
      mesh.scale.y = Math.max(share, MIN_LEVEL_SCALE);
    });
  }

  update(): boolean {
    return false;
  }

  labelAnchors(): ReadonlyMap<PartId, Object3D> {
    return this.anchors;
  }

  region(id: RegionId): Box3 {
    return regionFromSpec(REGION_SPECS[id]);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.tracker.dispose();
  }

  private mesh(geometry: BufferGeometry, group: string, finish: MaterialFinish): Mesh {
    const material = this.resources.materials.get(group, finish) as Material;
    return new Mesh(this.tracker.track(geometry), material);
  }

  private addRoom(): void {
    const slab = this.mesh(
      box({
        minX: COUNTER.x[0],
        maxX: COUNTER.x[1],
        minY: COUNTER.topY - COUNTER.thickness,
        maxY: COUNTER.topY,
        minZ: COUNTER.z[0],
        maxZ: COUNTER.z[1],
      }),
      UNDIMMED_GROUP,
      COUNTER_FINISH,
    );
    const wall = this.mesh(
      box({
        minX: COUNTER.x[0],
        maxX: COUNTER.x[1],
        minY: COUNTER.topY,
        maxY: COUNTER.wallTopY,
        minZ: COUNTER.wallZ - COUNTER.thickness,
        maxZ: COUNTER.wallZ,
      }),
      UNDIMMED_GROUP,
      WALL_FINISH,
    );
    this.root.add(slab, wall);
  }

  private addMachine(machine: MachineId): void {
    const group = new Group();
    group.position.x = MACHINE_ORIGINS[machine];
    group.add(
      this.mesh(box(boundsOf(FOOTPRINTS[machine])), MACHINE_NAME_PARTS[machine], SHELL_FINISH),
    );
    MACHINE_PARTS[machine].forEach((part) => {
      const [x, y, z] = PART_POSITIONS[part];
      const marker = this.mesh(
        new BoxGeometry(PART_MARKER_SIZE, PART_MARKER_SIZE, PART_MARKER_SIZE),
        part,
        MARKER_FINISH,
      );
      marker.position.set(x, y, z);
      group.add(marker);
      this.anchors.set(part, anchorAt(group, x, y, z));
    });
    this.machines.set(machine, group);
    this.root.add(group);
  }

  private addLiquid(liquid: Liquid): void {
    const level = this.mesh(levelGeometry(liquid.bounds), liquid.part, liquid.finish);
    level.position.y = liquid.bounds.y[0];
    this.machines.get(liquid.machine)?.add(level);
    this.levels.set(liquid, level);
  }
}

export function createPlaceholderAssembly(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  return new PlaceholderAssembly(resources).build(state);
}
