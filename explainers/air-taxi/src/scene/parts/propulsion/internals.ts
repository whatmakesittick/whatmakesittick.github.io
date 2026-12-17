import { BoxGeometry, CylinderGeometry, Group } from 'three';
import type { BufferGeometry, Mesh } from 'three';
import { FULL_TURN } from '@core/math';
import { TIP_POD } from '../../../model/layout';
import type { PartContext } from '../context';
import { meshOf } from '../context';
import { CUTAWAY } from './constants';
import type { Finishes } from './finishes';
import { lathe, merge } from './shapes';

export interface InternalSet {
  readonly copper: BufferGeometry;
  readonly dark: BufferGeometry;
  readonly cooler: BufferGeometry;
}

const TEETH = 24;
const TOOTH = [0.05, 0.034, 0.03] as const;

function box(size: readonly [number, number, number], at: readonly [number, number, number]) {
  return new BoxGeometry(...size).translate(...at);
}

function stator(scale: number): BufferGeometry {
  const ring = lathe(
    [
      [-0.16, 0.15],
      [-0.16, 0.195],
      [-0.07, 0.195],
      [-0.07, 0.15],
    ].map(([a, r]) => [a * scale, r * scale] as const),
    48,
  );
  const teeth = Array.from({ length: TEETH }, (_, i) => {
    const tooth = new BoxGeometry(TOOTH[0] * scale, TOOTH[1] * scale, TOOTH[2] * scale);
    tooth.translate(-0.115 * scale, 0.13 * scale, 0);
    return tooth.rotateX((i / TEETH) * FULL_TURN);
  });
  return merge([ring, ...teeth]);
}

function electronics(scale: number): BufferGeometry {
  const s = scale;
  return merge([
    box([0.15 * s, 0.1 * s, 0.26 * s], [-0.29 * s, 0.06 * s, 0]),
    box([0.15 * s, 0.1 * s, 0.26 * s], [-0.29 * s, -0.06 * s, 0]),
    new CylinderGeometry(0.03 * s, 0.03 * s, 0.3 * s, 10).translate(-0.2 * s, 0, 0.1 * s),
  ]);
}

function cooler(scale: number): BufferGeometry {
  const s = scale;
  const depth = CUTAWAY.coolerLength * s;
  const centre = -0.48 * s;
  const fins = Array.from({ length: CUTAWAY.fins }, (_, i) => {
    const z = (-0.16 + (0.32 * i) / (CUTAWAY.fins - 1)) * s;
    return box([depth, 0.3 * s, 0.006], [centre, 0, z]);
  });
  return merge([
    box([depth * 1.06, 0.03 * s, 0.34 * s], [centre, 0.165 * s, 0]),
    box([depth * 1.06, 0.03 * s, 0.34 * s], [centre, -0.165 * s, 0]),
    ...fins,
  ]);
}

export function internalSet(radius: number): InternalSet {
  const scale = radius / TIP_POD.radius;
  return { copper: stator(scale), dark: electronics(scale), cooler: cooler(scale) };
}

export function internalsGroup(
  context: PartContext,
  finishes: Finishes,
  set: InternalSet,
  parts: readonly (keyof InternalSet)[],
): Group {
  const group = new Group();
  const finish = { copper: 'copper', dark: 'inverter', cooler: 'cooler' } as const;
  parts.forEach((part) => {
    const mesh: Mesh = meshOf(context, set[part], finishes.get(finish[part]));
    group.add(mesh);
  });
  group.visible = false;
  return group;
}
