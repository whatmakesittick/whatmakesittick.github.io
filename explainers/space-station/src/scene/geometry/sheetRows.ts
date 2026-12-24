import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { seededRandom } from '@core/random';

export interface SheetRows {
  readonly from: number;
  readonly to: number;
  readonly rows: number;
  readonly left: number;
  readonly right: number;
  readonly facing: 1 | -1;
  readonly fold: number;
  readonly wander: number;
  readonly repeat: number;
  readonly seed: number;
}

export function sheetRows(sheet: SheetRows): BufferGeometry {
  const { from, to, rows, left, right, facing, fold, wander, repeat, seed } = sheet;
  const random = seededRandom(seed);
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const pitch = (to - from) / rows;
  const rise = Math.tan(fold) * pitch;
  const tilt = new Vector3();
  for (let row = 0; row < rows; row += 1) {
    const x0 = from + row * pitch;
    const folded = row % 2 === 0 ? 1 : -1;
    const y0 = folded > 0 ? 0 : rise;
    tilt
      .set(-folded * fold + (random() * 2 - 1) * wander, 1, (random() * 2 - 1) * wander)
      .multiplyScalar(facing)
      .normalize();
    const start = position.length / 3;
    position.push(
      x0,
      y0,
      left,
      x0,
      y0,
      right,
      x0 + pitch,
      rise - y0,
      left,
      x0 + pitch,
      rise - y0,
      right,
    );
    for (let i = 0; i < 4; i += 1) normal.push(tilt.x, tilt.y, tilt.z);
    const v0 = (row / rows) * repeat;
    const v1 = ((row + 1) / rows) * repeat;
    uv.push(0, v0, 1, v0, 0, v1, 1, v1);
    const [a, b, c, d] = [start, start + 1, start + 2, start + 3];
    if (facing > 0) index.push(a, b, d, a, d, c);
    else index.push(a, d, b, a, c, d);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}
