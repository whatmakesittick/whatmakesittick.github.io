import { AdditiveBlending, Color, Vector3 } from 'three';
import type { Camera, Object3D } from 'three';
import { FULL_TURN, smoothstep } from '@core/math';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { PointCloud, createPointMaterial } from '@core/scene/pointCloud';
import { registered } from '../context';
import type { PartContext } from '../context';
import type { SeaMood } from './mood';

const SNOW = {
  count: 2400,
  boxM: 16,
  edgeShare: 0.7,
  sizeM: 0.07,
  sinkMps: 0.04,
  wobbleM: 0.15,
  ambientAlpha: 0.5,
  lampAlpha: 0.95,
  lampReachM: 9,
  tint: '#cfe3ff',
  order: 5,
} as const;

const SPARKS = {
  count: 60,
  boxM: 24,
  sizeM: 0.16,
  flashRate: 0.35,
  flashSharpness: 10,
  tint: '#6dffd8',
  order: 6,
} as const;

const SEEDS = 4;

function wrap(value: number, centre: number, size: number): number {
  const half = size / 2;
  return ((((value - centre + half) % size) + size) % size) - half + centre;
}

class Field {
  readonly cloud: PointCloud;
  readonly seeds: Float32Array;
  readonly base: Float32Array;

  constructor(count: number, cloud: PointCloud, size: number) {
    this.cloud = cloud;
    this.seeds = Float32Array.from({ length: count * SEEDS }, () => Math.random());
    this.base = Float32Array.from({ length: count * 3 }, () => (Math.random() - 0.5) * size);
  }
}

export class MarineSnow {
  readonly object: Object3D;
  readonly sparkObject: Object3D;
  private readonly snow: Field;
  private readonly sparks: Field;
  private readonly drift = new Vector3();
  private readonly snowTint = new Color(SNOW.tint);
  private readonly sparkTint = new Color(SPARKS.tint);
  private readonly point = new Vector3();
  private time = 0;

  constructor(context: PartContext) {
    const snowMaterial = registered(
      context,
      UNDIMMED_GROUP,
      createPointMaterial(context.textures.dot, SNOW.sizeM),
    );
    const sparkMaterial = registered(
      context,
      UNDIMMED_GROUP,
      createPointMaterial(context.textures.glow, SPARKS.sizeM, AdditiveBlending),
    );
    this.snow = new Field(
      SNOW.count,
      new PointCloud(SNOW.count, snowMaterial, SNOW.order),
      SNOW.boxM,
    );
    this.sparks = new Field(
      SPARKS.count,
      new PointCloud(SPARKS.count, sparkMaterial, SPARKS.order),
      SPARKS.boxM,
    );
    context.tracker.track({ dispose: () => this.snow.cloud.dispose() });
    context.tracker.track({ dispose: () => this.sparks.cloud.dispose() });
    this.object = this.snow.cloud.points;
    this.sparkObject = this.sparks.cloud.points;
  }

  update(seconds: number, flow: Vector3, camera: Camera, mood: SeaMood): void {
    this.time += seconds;
    this.drift.addScaledVector(flow, -seconds);
    this.drift.y -= SNOW.sinkMps * seconds;
    this.writeSnow(camera.position, mood);
    this.writeSparks(camera.position, mood);
  }

  private writeSnow(eye: Vector3, mood: SeaMood): void {
    const { snow, point, drift, snowTint } = this;
    const fade = mood.extinctionPerM;
    for (let k = 0; k < SNOW.count; k++) {
      const seed = snow.seeds[k * SEEDS];
      const wobble = Math.sin(this.time * (0.3 + seed) + seed * FULL_TURN) * SNOW.wobbleM;
      point.set(
        wrap(snow.base[k * 3] + drift.x + wobble, eye.x, SNOW.boxM),
        wrap(snow.base[k * 3 + 1] + drift.y, eye.y, SNOW.boxM),
        wrap(snow.base[k * 3 + 2] + drift.z - wobble, eye.z, SNOW.boxM),
      );
      snow.cloud.setPoint(k, point.x, point.y, point.z);
      const reach = point.distanceTo(eye);
      const lamp = mood.lamp / (1 + (reach / SNOW.lampReachM) ** 2);
      const glow = mood.snow * (SNOW.ambientAlpha * mood.ambient + SNOW.lampAlpha * lamp);
      const edge =
        1 - smoothstep(SNOW.edgeShare, 1, (2 * this.farthestAxis(point, eye)) / SNOW.boxM);
      const alpha = glow * edge * Math.exp(-reach * fade) * (0.4 + 0.6 * snow.seeds[k * SEEDS + 1]);
      snow.cloud.setColor(k, snowTint.r, snowTint.g, snowTint.b, Math.min(alpha, 1));
    }
    snow.cloud.commit();
  }

  private farthestAxis(point: Vector3, eye: Vector3): number {
    return Math.max(
      Math.abs(point.x - eye.x),
      Math.abs(point.y - eye.y),
      Math.abs(point.z - eye.z),
    );
  }

  private writeSparks(eye: Vector3, mood: SeaMood): void {
    const { sparks, point, drift, sparkTint } = this;
    for (let k = 0; k < SPARKS.count; k++) {
      const [seed, rate, offset] = [
        sparks.seeds[k * SEEDS],
        sparks.seeds[k * SEEDS + 1],
        sparks.seeds[k * SEEDS + 2],
      ];
      point.set(
        wrap(sparks.base[k * 3] + drift.x, eye.x, SPARKS.boxM),
        wrap(sparks.base[k * 3 + 1] + drift.y * 0.3, eye.y, SPARKS.boxM),
        wrap(sparks.base[k * 3 + 2] + drift.z, eye.z, SPARKS.boxM),
      );
      sparks.cloud.setPoint(k, point.x, point.y, point.z);
      const pulse = Math.sin((this.time * SPARKS.flashRate * (0.5 + rate) + offset) * FULL_TURN);
      const flash = Math.max(0, pulse) ** SPARKS.flashSharpness * (0.4 + 0.6 * seed);
      const alpha =
        flash * mood.sparks * Math.exp(-point.distanceTo(eye) * mood.extinctionPerM * 0.6);
      sparks.cloud.setColor(k, sparkTint.r, sparkTint.g, sparkTint.b, alpha);
    }
    sparks.cloud.commit();
  }
}
