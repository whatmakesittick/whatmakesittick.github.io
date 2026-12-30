import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  Mesh,
  Vector2,
  Vector3,
} from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { Point } from '../../ids';
import { RIBBON_FRAGMENT, RIBBON_VERTEX } from '../shaders/ribbon';
import { COVERING, level, shaded, unpicked, vector } from './context';
import type { PartContext } from './context';

const SIDES = [-1, 1] as const;
const AXES = 3;
const FACTS = 4;
export const NEVER_COMING = -9;

export function refined(points: readonly Point[], times: number): readonly Point[] {
  const curve = new CatmullRomCurve3(
    points.map((point) => new Vector3(...point)),
    false,
    'centripetal',
  );
  return curve.getPoints((points.length - 1) * times).map(({ x, y, z }): Point => [x, y, z]);
}

export interface Strand {
  readonly points: readonly Point[];
  readonly tone: string;
  readonly power: number;
  readonly pixels: number;
  readonly metres?: number;
  shareAt?(index: number): number;
  strengthAt?(index: number): number;
  dashAt?(index: number): number;
}

export class Ribbon {
  readonly mesh: Mesh<BufferGeometry>;
  readonly reached = level(1);
  readonly power = level(1);
  readonly hull = { uFoot: vector(), uTip: vector(), uGirth: level(0) };
  private readonly starts: readonly number[];

  constructor(context: PartContext, sizes: readonly number[], layer: number) {
    let total = 0;
    this.starts = sizes.map((size) => {
      const start = total;
      total += size;
      return start;
    });
    const geometry = new BufferGeometry();
    const add = (name: string, width: number) =>
      geometry.setAttribute(
        name,
        new BufferAttribute(new Float32Array(total * SIDES.length * width), width),
      );
    ['position', 'aBefore', 'aAfter'].forEach((name) => add(name, AXES));
    ['aTone', 'aLine'].forEach((name) => add(name, FACTS));
    add('aSide', 1);
    const index = sizes.flatMap((size, line) =>
      Array.from({ length: size - 1 }, (_, step) => {
        const a = (this.starts[line] + step) * SIDES.length;
        return [a, a + 1, a + 2, a + 1, a + 3, a + 2];
      }).flat(),
    );
    geometry.setIndex(index);
    const uView = { value: new Vector2(1, 1) };
    const uDots = level(1);
    const material = shaded(
      context,
      UNDIMMED_GROUP,
      { uView, uDots, uReached: this.reached, uPower: this.power, ...this.hull },
      { vertexShader: RIBBON_VERTEX, fragmentShader: RIBBON_FRAGMENT, ...COVERING },
    );
    this.mesh = unpicked(new Mesh(context.tracker.track(geometry), material));
    this.mesh.renderOrder = layer;
    this.mesh.onBeforeRender = (renderer) => {
      renderer.getDrawingBufferSize(uView.value);
      uDots.value = renderer.getPixelRatio();
    };
  }

  write(line: number, strand: Strand): void {
    const { points, tone, power, pixels, metres = 0 } = strand;
    const { attributes } = this.mesh.geometry;
    const color = new Color(tone).multiplyScalar(power);
    const last = points.length - 1;
    points.forEach((point, step) => {
      const strength = strand.strengthAt?.(step) ?? 1;
      SIDES.forEach((side, second) => {
        const at = (this.starts[line] + step) * SIDES.length + second;
        attributes.position.setXYZ(at, ...point);
        attributes.aBefore.setXYZ(at, ...points[Math.max(0, step - 1)]);
        attributes.aAfter.setXYZ(at, ...points[Math.min(last, step + 1)]);
        attributes.aTone.setXYZW(at, color.r, color.g, color.b, strength);
        const share = strand.shareAt?.(step) ?? NEVER_COMING;
        attributes.aLine.setXYZW(at, share, pixels, metres, strand.dashAt?.(step) ?? 0);
        attributes.aSide.setX(at, side);
      });
    });
    Object.values(attributes).forEach((attribute) => {
      (attribute as BufferAttribute).needsUpdate = true;
    });
  }
}
