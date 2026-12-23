import { Color } from 'three';
import type { Points, Texture } from 'three';
import { registered } from '@core/scene/meshes';
import { PointCloud, createPointMaterial } from '@core/scene/pointCloud';
import type { PartId } from '../../../ids';
import { THEME } from '../../../theme';
import type { PartContext } from '../context';
import { paintedTexture } from '../room/canvasTexture';
import type { Painter } from '../room/canvasTexture';

const STEAM_COLOR = new Color(THEME.steam);
const VAPOUR_SIZE_PX = 64;
const VAPOUR_STOPS = [
  [0, 0.55],
  [0.55, 0.22],
  [1, 0],
] as const;

const paintVapour: Painter = (context, size) => {
  const half = size / 2;
  const gradient = context.createRadialGradient(half, half, 0, half, half, half);
  VAPOUR_STOPS.forEach(([offset, alpha]) =>
    gradient.addColorStop(offset, `rgba(255,255,255,${alpha})`),
  );
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
};

export function vapourTexture(context: PartContext): Texture {
  return context.tracker.track(paintedTexture(VAPOUR_SIZE_PX, paintVapour, [1, 1]));
}

export class Steam {
  readonly points: Points;
  private readonly cloud: PointCloud;
  private readonly capacity: number;
  private count = 0;

  constructor(
    context: PartContext,
    part: PartId,
    capacity: number,
    sizeM: number,
    texture: Texture = context.textures.dot,
  ) {
    const material = registered(context, part, createPointMaterial(texture, sizeM));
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
