import { AdditiveBlending, Color } from 'three';
import type { MeshStandardMaterial, Points } from 'three';
import { registered } from '@core/scene/meshes';
import { PointCloud, createPointMaterial } from '@core/scene/pointCloud';
import type { PartId } from '../../../ids';
import type { Vec3 } from '../../geometry/meshBuilder';
import type { PartContext } from '../context';

const HEAT_RAMP = [
  { at: 0, color: new Color('#120302') },
  { at: 0.35, color: new Color('#8a1405') },
  { at: 0.7, color: new Color('#e4470e') },
  { at: 1, color: new Color('#ffa347') },
] as const;
const HALO_ALPHA = 0.55;
const HIDDEN_BELOW = 0.02;
const scratch = new Color();

export function heatColor(share: number, target: Color): Color {
  const heat = Math.min(Math.max(share, 0), 1);
  const upper = HEAT_RAMP.findIndex((stop) => stop.at >= heat);
  if (upper <= 0) return target.copy(HEAT_RAMP[0].color);
  const low = HEAT_RAMP[upper - 1];
  const high = HEAT_RAMP[upper];
  return target.lerpColors(low.color, high.color, (heat - low.at) / (high.at - low.at));
}

export function applyHeat(material: MeshStandardMaterial, share: number, gain: number): void {
  heatColor(share, material.emissive);
  material.emissiveIntensity = share > HIDDEN_BELOW ? gain : 0;
}

export class HeatHalo {
  readonly points: Points;
  private readonly cloud: PointCloud;
  private readonly spots: readonly Vec3[];

  constructor(context: PartContext, part: PartId, spots: readonly Vec3[], sizeM: number) {
    const material = createPointMaterial(context.textures.glow, sizeM, AdditiveBlending);
    registered(context, part, material);
    this.cloud = new PointCloud(spots.length, material);
    context.tracker.track(this.cloud);
    this.points = this.cloud.points;
    this.spots = spots;
    spots.forEach((spot, index) => this.cloud.setPoint(index, ...spot));
  }

  set(share: number): void {
    heatColor(share, scratch);
    const alpha = HALO_ALPHA * Math.min(Math.max(share, 0), 1);
    this.spots.forEach((_, index) =>
      this.cloud.setColor(index, scratch.r, scratch.g, scratch.b, alpha),
    );
    this.points.visible = share > HIDDEN_BELOW;
    this.cloud.commit();
  }
}
