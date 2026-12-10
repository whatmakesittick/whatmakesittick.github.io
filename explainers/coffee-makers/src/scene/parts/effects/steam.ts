import { Color } from 'three';
import type { Points } from 'three';
import { PointCloud, createPointMaterial } from '@core/scene/pointCloud';
import type { PartId } from '../../../ids';
import { THEME } from '../../../theme';
import { registered } from '../context';
import type { PartContext } from '../context';

const STEAM_COLOR = new Color(THEME.steam);

export class Steam {
  readonly points: Points;
  private readonly cloud: PointCloud;
  private readonly capacity: number;
  private count = 0;

  constructor(context: PartContext, part: PartId, capacity: number, sizeM: number) {
    const material = registered(context, part, createPointMaterial(context.textures.dot, sizeM));
    this.cloud = new PointCloud(capacity, material);
    context.tracker.track(this.cloud);
    this.points = this.cloud.points;
    this.capacity = capacity;
  }

  begin(): this {
    this.count = 0;
    return this;
  }

  add(x: number, y: number, z: number, alpha: number): this {
    if (this.count >= this.capacity || alpha <= 0) return this;
    this.cloud.setPoint(this.count, x, y, z);
    this.cloud.setColor(this.count, STEAM_COLOR.r, STEAM_COLOR.g, STEAM_COLOR.b, alpha);
    this.count += 1;
    return this;
  }

  end(): void {
    for (let index = this.count; index < this.capacity; index += 1) {
      this.cloud.setColor(index, 0, 0, 0, 0);
    }
    this.points.visible = this.count > 0;
    this.cloud.commit();
  }
}
