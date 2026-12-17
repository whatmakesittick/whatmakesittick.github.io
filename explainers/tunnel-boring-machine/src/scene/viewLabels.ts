import type { LabelPolicy } from '@core/scene/presetBinder';
import { LABEL_PRIORITY } from '../ids';
import type { AssemblyState, PartId, ViewId } from '../ids';

export const LABEL_LIMIT = 4;

const NONE: ReadonlySet<string> = new Set();

const TOGGLED_PARTS: Readonly<Partial<Record<PartId, ViewId>>> = {
  forceArrows: 'forces',
  ground: 'ground',
  river: 'ground',
};

const WATER_PARTS: ReadonlySet<PartId> = new Set<PartId>(['river']);

export interface LabelScene {
  view: AssemblyState['view'];
  water: boolean;
}

export function labelSceneOf({ view, run }: AssemblyState): LabelScene {
  return { view, water: run.surface.waterY !== null };
}

function sameScene(a: LabelScene | null, b: LabelScene): boolean {
  if (!a || a.water !== b.water) return false;
  return Object.values(TOGGLED_PARTS).every((id) => a.view[id] === b.view[id]);
}

function isShown(id: PartId, scene: LabelScene): boolean {
  const toggle = TOGGLED_PARTS[id];
  if (toggle && !scene.view[toggle]) return false;
  return scene.water || !WATER_PARTS.has(id);
}

export function keptLabels(ids: ReadonlySet<string>, scene: LabelScene | null): Set<string> {
  const kept = LABEL_PRIORITY.filter((id) => ids.has(id) && (!scene || isShown(id, scene)));
  return new Set(kept.slice(0, LABEL_LIMIT));
}

export class ViewLabels implements LabelPolicy {
  private readonly policy: LabelPolicy;
  private wanted: ReadonlySet<string> = NONE;
  private pinned: ReadonlySet<string> = NONE;
  private scene: LabelScene | null = null;

  constructor(policy: LabelPolicy) {
    this.policy = policy;
  }

  setWanted(wanted: ReadonlySet<string>, pinned: ReadonlySet<string>): void {
    this.wanted = wanted;
    this.pinned = pinned;
    this.publish();
  }

  follow(state: AssemblyState): void {
    const scene = labelSceneOf(state);
    if (sameScene(this.scene, scene)) return;
    this.scene = { view: { ...scene.view }, water: scene.water };
    this.publish();
  }

  private publish(): void {
    this.policy.setWanted(keptLabels(this.wanted, this.scene), keptLabels(this.pinned, this.scene));
  }
}
