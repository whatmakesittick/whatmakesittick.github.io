import type { Object3D } from 'three';
import { runPaced } from '@core/scene/pacing';
import type {
  AssemblyState,
  GroundView,
  Inputs,
  PartId,
  SightId,
  SpaceView,
  SunView,
} from '../ids';
import { OPENING, START_UNITS, assemblyStateOf } from '../model';
import type { RimProfile } from '../model';
import { loadRim, loadSpaceMaps, openGround, openSpace, openSun } from './worlds';
import type { Compile, SpaceWorld, World, WorldResources } from './worlds';

export interface OpenWorld {
  readonly root: Object3D;
  show(state: AssemblyState): void;
  update(deltaSeconds: number, cameraDistance: number): boolean;
  labelAnchors(): ReadonlyMap<PartId, Object3D>;
  warmUp(compile: Compile): void;
  dispose(): void;
}

function read<Reading>(reading: Reading | null): Reading {
  if (reading === null) throw new Error('The state holds no reading for this world');
  return reading;
}

function asOpen<Reading, View>(
  world: World<Reading, View>,
  readingOf: (state: AssemblyState) => Reading | null,
): OpenWorld {
  return {
    root: world.root,
    show: (state) => world.setState(read(readingOf(state)), state.view as View),
    update: (deltaSeconds, cameraDistance) => world.update(deltaSeconds, cameraDistance),
    labelAnchors: () => world.labelAnchors(),
    warmUp: (compile) => world.warmUp(compile),
    dispose: () => world.dispose(),
  };
}

export const RETRY_MS = 3000;

export function pause(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

const BEFORE_THE_VISIT: Readonly<Record<SightId, readonly [inputs: Inputs, unit: number]>> = {
  space: [OPENING, START_UNITS.shadow],
  ground: [{ ...OPENING, sight: 'ground', preset: 'ground' }, START_UNITS.ground],
  sun: [{ ...OPENING, sight: 'sun', preset: 'corona' }, START_UNITS.corona],
};

export type Hang = (world: OpenWorld) => Promise<void>;

export class WorldShelf {
  private readonly resources: WorldResources;
  private readonly hang: Hang;
  private readonly opening = new Map<SightId, Promise<void>>();
  private readonly worlds = new Map<SightId, OpenWorld>();
  private readonly built: OpenWorld[] = [];
  private space: SpaceWorld | null = null;
  private moonRim: RimProfile | null = null;
  private hasPictures = false;
  private closed = false;

  constructor(resources: WorldResources, hang: Hang) {
    this.resources = resources;
    this.hang = hang;
  }

  get rim(): RimProfile | null {
    return this.moonRim;
  }

  get dressed(): boolean {
    return this.hasPictures;
  }

  get(sight: SightId): OpenWorld | undefined {
    return this.worlds.get(sight);
  }

  open(sight: SightId, state?: AssemblyState): Promise<void> {
    const known = this.opening.get(sight);
    if (known) return known;
    const first = state?.sight === sight ? state : assemblyStateOf(...BEFORE_THE_VISIT[sight]);
    const opening = this.openWith(sight, first).catch(async (error: unknown) => {
      await pause(RETRY_MS);
      this.opening.delete(sight);
      throw error;
    });
    this.opening.set(sight, opening);
    return opening;
  }

  async dress(): Promise<void> {
    const { space } = this;
    if (!space || this.hasPictures) return;
    const maps = await loadSpaceMaps();
    if (this.closed) return;
    this.hasPictures = true;
    await runPaced(space.dress(maps));
  }

  dispose(): void {
    this.closed = true;
    this.built.forEach((world) => world.dispose());
    this.worlds.clear();
    this.space = null;
  }

  private async openWith(sight: SightId, first: AssemblyState): Promise<void> {
    const world = await this.build(sight, first);
    if (this.closed) {
      world.dispose();
      return;
    }
    world.root.visible = false;
    this.built.push(world);
    await this.hang(world);
    if (!this.closed) this.worlds.set(sight, world);
  }

  private async build(sight: SightId, { space, ground, sun, view }: AssemblyState) {
    const { resources } = this;
    if (sight === 'space') {
      const world = await runPaced(await openSpace(resources, read(space), view as SpaceView));
      this.space = world;
      return asOpen(world, (state) => state.space);
    }
    if (sight === 'ground') {
      const world = await runPaced(await openGround(resources, read(ground), view as GroundView));
      return asOpen(world, (state) => state.ground);
    }
    const rim = loadRim();
    const world = await runPaced(await openSun(resources, read(sun), view as SunView, rim));
    this.moonRim = await rim;
    return asOpen(world, (state) => state.sun);
  }
}
