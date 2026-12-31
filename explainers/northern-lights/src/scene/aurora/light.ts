import { Color, Vector3 } from 'three';
import { EARTH_KM } from '../../model';
import type { ChannelValues } from '../../model';
import { FOOT_KM } from './constants';
import { ORIGIN_KM, STRIDE } from './strands';
import type { LightTable } from './table';

const HEART_KM = 118;
const EVERY = 12;
const FIELDS = 4;
const LEAST_KM = 60;
const HORIZON = { start: -0.01, end: 0.12 } as const;

export class SkyLight {
  private readonly places: Float32Array;
  private readonly columns: Float32Array;
  private count = 0;

  constructor(points: number) {
    this.places = new Float32Array(Math.ceil(points / EVERY) * FIELDS);
    this.columns = new Float32Array(Math.ceil(points / EVERY));
  }

  clear(): void {
    this.count = 0;
  }

  gather(points: Float32Array, start: number, end: number, column: number): void {
    for (let index = start; index + EVERY < end; index += EVERY) {
      const at = index * STRIDE;
      const next = at + EVERY * STRIDE;
      let reach = 0;
      for (const axis of [0, 1, 2]) reach += (points[next + axis] - points[at + axis]) ** 2;
      const place = this.count * FIELDS;
      for (const axis of [0, 1, 2]) {
        this.places[place + axis] =
          points[at + axis] + points[at + 4 + axis] * (HEART_KM - FOOT_KM);
      }
      this.places[place + 3] = points[at + 7] * Math.sqrt(reach);
      this.columns[this.count] = column;
      this.count += 1;
    }
  }

  onGround(site: Vector3, normal: Vector3, table: LightTable, weights: ChannelValues): Color {
    const from = site.clone().multiplyScalar(EARTH_KM).sub(ORIGIN_KM);
    const up = site.clone().normalize();
    const way = new Vector3();
    const light = new Color(0, 0, 0);
    const tone = new Color();
    for (let index = 0; index < this.count; index += 1) {
      const place = index * FIELDS;
      way.fromArray(this.places, place).sub(from);
      const away = Math.max(way.length(), LEAST_KM);
      way.divideScalar(away);
      const height = way.dot(up);
      const seen = Math.min(
        Math.max((height - HORIZON.start) / (HORIZON.end - HORIZON.start), 0),
        1,
      );
      const facing = Math.max(way.dot(normal), 0) * seen;
      if (facing === 0) continue;
      const power = (this.places[place + 3] * facing) / (away * away * Math.PI);
      const { r, g, b } = table.toneOf(this.columns[index], weights, tone);
      light.r += r * power;
      light.g += g * power;
      light.b += b * power;
    }
    return light;
  }
}
