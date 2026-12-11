import { Group } from 'three';
import type { Box3, Object3D } from 'three';
import type { Steps } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import type { AssemblyState, PartId, RegionId } from '../ids';
import { pipeX, slotWidth } from '../model/layout';
import type { Assembly, AssemblyResources, Compile } from './assembly';
import { CHEST_BUILD } from './constants';
import { buildAction } from './parts/action';
import { buildAir } from './parts/air';
import { buildBench } from './parts/bench';
import { buildCase } from './parts/case';
import { buildChest } from './parts/chest';
import type { PartContext, SceneUnit } from './parts/context';
import { setCut } from './parts/cut';
import { buildGlow } from './parts/glow';
import { buildKeyboard } from './parts/keyboard';
import { buildMouthModel } from './parts/mouthModel';
import { buildRanks } from './parts/ranks';
import { buildRoom } from './parts/room';
import type { Room } from './parts/room';
import { buildWind } from './parts/wind';
import { organRegion } from './regions';

type Builder = (context: PartContext) => SceneUnit;

const BEFORE_RANKS: readonly Builder[] = [
  buildCase,
  buildKeyboard,
  buildAction,
  buildChest,
  buildWind,
];
const AFTER_RANKS: readonly Builder[] = [buildGlow, buildAir, buildMouthModel, buildBench];

function sectionCut({ section, note }: AssemblyState): void {
  if (!section) {
    setCut(null, null);
    return;
  }
  const edge = (slotWidth(note) - CHEST_BUILD.barM) / 2 - 0.0005;
  setCut(pipeX(note) + edge, pipeX(note));
}

function supplyChanged(next: AssemblyState, last: AssemblyState): boolean {
  return next.blower !== last.blower || next.windMm !== last.windMm || next.stops !== last.stops;
}

function isSounding({ channelWind, pipes }: AssemblyState): boolean {
  return channelWind > 0 || pipes.some((pipe) => pipe.level > 0);
}

class PipeOrganAssembly implements Assembly {
  readonly root = new Group();
  private readonly tracker = new ResourceTracker();
  private readonly anchors = new Map<PartId, Object3D>();
  private readonly units: SceneUnit[] = [];
  private readonly context: PartContext;
  private room: Room | null = null;
  private state: AssemblyState;
  private seconds = 0;
  private placed = false;

  constructor(resources: AssemblyResources, state: AssemblyState) {
    this.context = { ...resources, tracker: this.tracker };
    this.state = state;
    this.root.name = 'pipeOrgan';
  }

  *build(): Steps<Assembly> {
    this.room = buildRoom(this.context);
    this.root.add(this.room.root);
    for (const builder of BEFORE_RANKS) {
      yield;
      this.add(builder(this.context));
    }
    yield;
    this.add(yield* buildRanks(this.context));
    for (const builder of AFTER_RANKS) {
      yield;
      this.add(builder(this.context));
    }
    yield;
    this.setState(this.state);
    return this;
  }

  setState(state: AssemblyState): void {
    const eased = this.placed && supplyChanged(state, this.state);
    this.state = state;
    this.placed = true;
    sectionCut(state);
    this.room?.showStation(state.station);
    this.units.forEach((unit) => unit.setState(state, eased));
  }

  update(deltaSeconds: number): boolean {
    const eased = this.units.map((unit) => unit.ease?.(deltaSeconds) ?? false).some(Boolean);
    const sounding = isSounding(this.state);
    if (sounding) {
      this.seconds += deltaSeconds;
      this.units.forEach((unit) => unit.animate?.(this.seconds));
    }
    return sounding || eased;
  }

  labelAnchors(): ReadonlyMap<PartId, Object3D> {
    return this.anchors;
  }

  region(id: RegionId): Box3 {
    return organRegion(id, this.state.note);
  }

  warmUp(compile: Compile): void {
    const hidden: Object3D[] = [];
    this.root.traverse((object) => {
      if (!object.visible) hidden.push(object);
    });
    hidden.forEach((object) => void compile(object));
  }

  dispose(): void {
    setCut(null, null);
    this.root.removeFromParent();
    this.tracker.dispose();
  }

  private add(unit: SceneUnit): void {
    this.units.push(unit);
    this.root.add(unit.root);
    unit.anchors.forEach((anchor, part) => this.anchors.set(part, anchor));
  }
}

export function createPipeOrganAssembly(
  resources: AssemblyResources,
  state: AssemblyState,
): Steps<Assembly> {
  return new PipeOrganAssembly(resources, state).build();
}
