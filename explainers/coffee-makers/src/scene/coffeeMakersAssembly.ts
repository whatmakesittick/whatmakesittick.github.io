import { Group } from 'three';
import type { Box3, Object3D, Vector3 } from 'three';
import { clamp, smoothstep } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import type { AssemblyState, MachineId, PartId, RegionId } from '../ids';
import type { Assembly, AssemblyResources, Compile } from './assembly';
import { CUT, DETAIL, OPENING } from './constants';
import { closeUpFactor } from './parts/closeUp';
import type { MachineBuild, PartContext } from './parts/context';
import { setCutGlow, setCutShare } from './parts/cut';
import { buildDrip } from './parts/drip/dripMachine';
import { showDroplets } from './parts/effects/droplets';
import { buildEspresso } from './parts/espresso/espressoMachine';
import { buildMoka } from './parts/moka/mokaPot';
import { buildRoom } from './parts/room/room';
import { machineCentre, regionBox } from './regions';

type MachineBuilder = (context: PartContext) => Steps<MachineBuild>;

const MACHINE_BUILDERS: readonly MachineBuilder[] = [buildMoka, buildDrip, buildEspresso];
const CLOSE_UP_STEP = 0.002;
const SHUT = 0;
const OPEN = 1;
const MS_PER_SECOND = 1000;
const GLOW_FADE_FROM = 0.8;
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function wantsOpening(): boolean {
  return typeof matchMedia === 'function' && !matchMedia(REDUCED_MOTION).matches;
}

class Opening {
  private elapsed = 0;
  private lastWall = -1;

  progress(deltaSeconds: number): number {
    const now = performance.now();
    const wallSeconds = this.lastWall < 0 ? 0 : (now - this.lastWall) / MS_PER_SECOND;
    this.lastWall = now;
    this.elapsed += Math.max(deltaSeconds, Math.min(wallSeconds, OPENING.maxStepSeconds));
    return clamp((this.elapsed - OPENING.holdSeconds) / OPENING.sweepSeconds, SHUT, OPEN);
  }
}

class CoffeeMakersAssembly implements Assembly {
  readonly root = new Group();
  private readonly tracker = new ResourceTracker();
  private readonly anchors = new Map<PartId, Object3D>();
  private readonly machines: MachineBuild[] = [];
  private readonly context: PartContext;
  private cutShare = SHUT;
  private cutTarget = SHUT;
  private placed = false;
  private chosen: MachineId = 'moka';
  private closeUp = 1;
  private readonly detailed = new Map<MachineId, boolean>();
  private opening: Opening | null = wantsOpening() ? new Opening() : null;

  constructor(resources: AssemblyResources) {
    this.context = { ...resources, tracker: this.tracker };
    this.root.name = 'coffeeMakers';
  }

  *build(state: AssemblyState): Steps<Assembly> {
    this.root.add(buildRoom(this.context));
    for (const builder of MACHINE_BUILDERS) {
      yield;
      this.add(yield* builder(this.context));
    }
    this.setState(state);
    return this;
  }

  setState(state: AssemblyState): void {
    this.chosen = state.machine;
    this.aimCut(state.view.cutaway);
    this.machines.forEach((machine) => machine.setState(state));
  }

  update(deltaSeconds: number, camera: Vector3): boolean {
    this.followCamera(camera);
    if (this.opening) return this.open(this.opening.progress(deltaSeconds));
    return this.easeCut(deltaSeconds);
  }

  labelAnchors(): ReadonlyMap<PartId, Object3D> {
    return this.anchors;
  }

  region(id: RegionId): Box3 {
    return regionBox(id);
  }

  warmUp(compile: Compile): void {
    const hidden: Object3D[] = [];
    this.root.traverse((object) => {
      if (!object.visible) hidden.push(object);
    });
    hidden.forEach((object) => void compile(object));
  }

  dispose(): void {
    this.root.removeFromParent();
    this.tracker.dispose();
  }

  private add(machine: MachineBuild): void {
    this.machines.push(machine);
    this.root.add(machine.root);
    machine.anchors.forEach((anchor, part) => this.anchors.set(part, anchor));
  }

  private aimCut(cutaway: boolean): void {
    this.cutTarget = cutaway ? OPEN : SHUT;
    if (this.placed) return;
    this.placed = true;
    this.applyCut(this.opening ? SHUT : this.cutTarget);
  }

  private open(progress: number): boolean {
    const done = this.cutTarget === SHUT || progress >= OPEN;
    const sweeping = !done && progress > SHUT;
    setCutGlow(sweeping ? 1 - smoothstep(progress, GLOW_FADE_FROM, OPEN) : 0);
    this.applyCut(this.cutTarget === SHUT ? this.cutShare : progress);
    if (done) this.opening = null;
    return true;
  }

  private easeCut(deltaSeconds: number): boolean {
    if (this.cutShare === this.cutTarget) return false;
    const step = deltaSeconds / CUT.easeSeconds;
    const direction = Math.sign(this.cutTarget - this.cutShare);
    this.applyCut(clamp(this.cutShare + direction * step, SHUT, OPEN));
    return this.cutShare !== this.cutTarget;
  }

  private applyCut(share: number): void {
    this.cutShare = share;
    setCutShare(share);
    const open = share > SHUT;
    this.machines.forEach((machine) => machine.setSection(open));
  }

  private followCamera(camera: Vector3): void {
    this.machines.forEach(({ id, root }) => {
      const shown = camera.distanceTo(machineCentre(id)) < DETAIL.farM;
      if (this.detailed.get(id) === shown) return;
      this.detailed.set(id, shown);
      showDroplets(root, shown);
    });
    const factor = closeUpFactor(camera.distanceTo(machineCentre(this.chosen)));
    if (Math.abs(factor - this.closeUp) < CLOSE_UP_STEP) return;
    this.closeUp = factor;
    this.machines.forEach((machine) => machine.setCloseUp(factor));
  }
}

export function createCoffeeMakersAssembly(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  return new CoffeeMakersAssembly(resources).build(state);
}
