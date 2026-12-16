import type { Group, Object3D } from 'three';
import type { FigureBody } from '@core/figure/body/figureBody';
import type { ResourceTracker } from '@core/scene/resources';
import type { RiderStance } from '../../../ids';
import type { Rider } from './index';
import type { StancePose } from './stance/pose';
import type { RiderRig } from './stance/riderRig';

export interface RiderParts {
  readonly root: Group;
  readonly headAnchor: Object3D;
  readonly rig: RiderRig;
  readonly body: FigureBody;
  readonly followers: readonly (() => void)[];
  readonly fitters: readonly ((pose: StancePose) => void)[];
  readonly tracker: ResourceTracker;
}

export class RiderFigure implements Rider {
  readonly root: Group;
  readonly headAnchor: Object3D;
  private readonly parts: RiderParts;
  private applied: RiderStance | null = null;

  constructor(parts: RiderParts) {
    this.parts = parts;
    this.root = parts.root;
    this.headAnchor = parts.headAnchor;
  }

  setStance(stance: RiderStance): void {
    if (this.applied === stance) return;
    this.applied = stance;
    const { rig, body, followers, fitters } = this.parts;
    const pose = rig.pose(stance);
    body.update();
    followers.forEach((follow) => follow());
    fitters.forEach((fit) => fit(pose));
  }

  dispose(): void {
    this.root.removeFromParent();
    this.parts.tracker.dispose();
  }
}
