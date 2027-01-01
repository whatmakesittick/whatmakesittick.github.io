import { runPaced } from '@core/scene/pacing';
import type { AssemblyState, Inputs, PresetId, SightId } from '../ids';
import { OPENING, START_UNITS, assemblyStateOf } from '../model';
import { loadStars, openField, openGround, openOrbit } from './worlds';
import type { GroundWorld, World, WorldResources } from './worlds';

export const RETRY_MS = 3000;

export function pause(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

const FIRST_CHAPTERS: Readonly<Record<SightId, PresetId>> = {
  ground: 'curtains',
  orbit: 'colours',
  field: 'wind',
};

function beforeTheVisit(sight: SightId): AssemblyState {
  const preset = FIRST_CHAPTERS[sight];
  const inputs: Inputs = { ...OPENING, sight, preset };
  return assemblyStateOf(inputs, START_UNITS[preset], false);
}

export type Hang = (world: World) => Promise<void>;

export class WorldShelf {
  private readonly resources: WorldResources;
  private readonly hang: Hang;
  private readonly opening = new Map<SightId, Promise<void>>();
  private readonly worlds = new Map<SightId, World>();
  private readonly built: World[] = [];
  private ground: GroundWorld | null = null;
  private hasStars = false;
  private closed = false;

  constructor(resources: WorldResources, hang: Hang) {
    this.resources = resources;
    this.hang = hang;
  }

  get dressed(): boolean {
    return this.hasStars;
  }

  get(sight: SightId): World | undefined {
    return this.worlds.get(sight);
  }

  open(sight: SightId, state?: AssemblyState): Promise<void> {
    const known = this.opening.get(sight);
    if (known) return known;
    const first = state?.sight === sight ? state : beforeTheVisit(sight);
    const opening = this.openWith(sight, first).catch(async (error: unknown) => {
      await pause(RETRY_MS);
      this.opening.delete(sight);
      throw error;
    });
    this.opening.set(sight, opening);
    return opening;
  }

  async dress(): Promise<void> {
    const { ground } = this;
    if (!ground || this.hasStars) return;
    const stars = await loadStars();
    if (this.closed) return;
    this.hasStars = true;
    await runPaced(ground.dress(stars));
  }

  dispose(): void {
    this.closed = true;
    this.built.forEach((world) => world.dispose());
    this.worlds.clear();
    this.ground = null;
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

  private async build(sight: SightId, first: AssemblyState): Promise<World> {
    if (sight === 'orbit') return runPaced(await openOrbit(this.resources, first));
    if (sight === 'field') return runPaced(await openField(this.resources, first));
    this.ground = await runPaced(await openGround(this.resources, first));
    return this.ground;
  }
}
