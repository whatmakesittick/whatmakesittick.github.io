import { Object3D } from 'three';
import type { Box3, Vector3 } from 'three';
import { regionFromSpec } from '@core/scene/regions';
import type { AssemblyState, RegionId } from '../ids';
import { depthOf, pipePoint, sliderOf } from '../model/pipe';
import { REGIONS } from '../model/views';

const GLIDE_RATE = 9;
const ARRIVED = 0.05;
const LABEL_BELOW_M = 130;
const LABEL_ABOVE_M = 170;
const NEAR_THE_CORE_M = 1200;

const CONDUIT_LABEL_M = { deep: 750, throat: 150 } as const;

export class PipeAnchor {
  readonly object = new Object3D();
  private readonly stillness: boolean;
  private slider: number;
  private goal: number;

  constructor(depthM: number, stillness: boolean) {
    this.stillness = stillness;
    this.slider = sliderOf(depthM);
    this.goal = this.slider;
    this.object.name = 'pipeAnchor';
    this.place();
  }

  get depthM(): number {
    return depthOf(this.slider);
  }

  goTo(depthM: number): void {
    this.goal = sliderOf(depthM);
    if (this.stillness) this.arrive();
  }

  update(deltaSeconds: number): boolean {
    if (this.slider === this.goal) return false;
    this.slider += (this.goal - this.slider) * (1 - Math.exp(-GLIDE_RATE * deltaSeconds));
    if (Math.abs(this.goal - this.slider) < ARRIVED) this.arrive();
    this.place();
    return true;
  }

  private arrive(): void {
    this.slider = this.goal;
    this.place();
  }

  private place(): void {
    this.object.position.set(...pipePoint(this.depthM));
  }
}

export function regionBox(id: RegionId, pipeAt: Vector3): Box3 {
  const box = regionFromSpec(REGIONS[id]);
  return id === 'pipe' ? box.translate(pipeAt) : box;
}

export function conduitLabelM({ view, froth }: Pick<AssemblyState, 'view' | 'froth'>): number {
  if (view === 'pipe' && froth) {
    const { depthM } = froth;
    return depthM + (depthM < NEAR_THE_CORE_M ? LABEL_BELOW_M : -LABEL_ABOVE_M);
  }
  return view === 'throat' ? CONDUIT_LABEL_M.throat : CONDUIT_LABEL_M.deep;
}
