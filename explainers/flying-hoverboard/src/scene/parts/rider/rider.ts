import type { Group, Object3D } from 'three';
import type { FigureBody } from '@core/figure/body/figureBody';
import type { ResourceTracker } from '@core/scene/resources';
import type { RiderStance } from '../../../ids';
import type { ClothSmoother } from './garments/smooth';
import type { Rider } from './index';
import type { StancePose } from './stance/pose';
import type { RiderRig } from './stance/riderRig';

export interface RiderParts {
  readonly root: Group;
  readonly headAnchor: Object3D;
  readonly rig: RiderRig;
  readonly body: FigureBody;
  readonly smoother: ClothSmoother;
  readonly followers: readonly (() => void)[];
  readonly fitters: readonly ((pose: StancePose) => void)[];
  readonly tracker: ResourceTracker;
}

function sameStance(a: RiderStance | null, b: RiderStance): boolean {
  if (!a) return false;
  return (
    a.shift[0] === b.shift[0] &&
    a.shift[1] === b.shift[1] &&
    a.knee === b.knee &&
    a.hip === b.hip &&
    a.ankle === b.ankle &&
    a.armsOut === b.armsOut &&
    a.torsoYaw === b.torsoYaw &&
    a.headYaw === b.headYaw
  );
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
    if (sameStance(this.applied, stance)) return;
    this.applied = stance;
    const { rig, body, smoother, followers, fitters } = this.parts;
    const pose = rig.pose(stance);
    smoother.apply();
    body.update();
    followers.forEach((follow) => follow());
    fitters.forEach((fit) => fit(pose));
  }

  dispose(): void {
    this.root.removeFromParent();
    this.parts.tracker.dispose();
  }
}
