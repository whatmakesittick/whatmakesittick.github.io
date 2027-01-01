import { FOOT_KM } from './constants';
import { STRIDE } from './strands';

const HEART_KM = 118;
const EVERY = 12;
export const HEART_FIELDS = 5;

export class Hearts {
  readonly places: Float32Array;
  count = 0;

  constructor(points: number) {
    this.places = new Float32Array(Math.ceil(points / EVERY) * HEART_FIELDS);
  }

  gather(points: Float32Array, start: number, end: number, column: number): void {
    for (let index = start; index + EVERY < end; index += EVERY) {
      const at = index * STRIDE;
      const next = at + EVERY * STRIDE;
      const place = this.count * HEART_FIELDS;
      let reach = 0;
      for (let axis = 0; axis < 3; axis += 1) {
        reach += (points[next + axis] - points[at + axis]) ** 2;
        this.places[place + axis] =
          points[at + axis] + points[at + 4 + axis] * (HEART_KM - FOOT_KM);
      }
      this.places[place + 3] = points[at + 7] * Math.sqrt(reach);
      this.places[place + 4] = column;
      this.count += 1;
    }
  }
}
