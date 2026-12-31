import { BufferAttribute, BufferGeometry, Color, DoubleSide } from 'three';
import type { Mesh, Vector3 } from 'three';
import { drawn, level, shaded } from '../../field/context';
import { LAYERS } from '../constants';
import type { OrbitContext } from '../context';
import { STROKE_FRAGMENT, STROKE_VERTEX } from '../shaders/strokes';

export interface Stroke {
  readonly places: readonly Vector3[];
  readonly power: (share: number) => number;
}

const SIDES = [-1, 1] as const;
const XYZ = 3;

export class Strokes {
  readonly mesh: Mesh;
  readonly uShown = level(1);
  private readonly geometry = new BufferGeometry();

  constructor(context: OrbitContext, name: string, color: string, wide: number) {
    const material = shaded(
      context,
      { uTone: { value: new Color(color) }, uWide: level(wide), uShown: this.uShown },
      {
        vertexShader: STROKE_VERTEX,
        fragmentShader: STROKE_FRAGMENT,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: DoubleSide,
      },
    );
    this.mesh = drawn(context, this.geometry, material, name, LAYERS.strokes);
  }

  lay(strokes: readonly Stroke[]): void {
    const fields = { position: [], aBefore: [], aAfter: [], aLook: [] } as Record<string, number[]>;
    const index: number[] = [];
    strokes.forEach(({ places, power }) => {
      const last = places.length - 1;
      places.forEach((place, at) => {
        const here = fields.position.length / XYZ;
        const [before, after] = [places[Math.max(at - 1, 0)], places[Math.min(at + 1, last)]];
        SIDES.forEach((side) => {
          fields.position.push(...place);
          fields.aBefore.push(...before);
          fields.aAfter.push(...after);
          fields.aLook.push(side, power(at / last));
        });
        if (at < last) index.push(here, here + 1, here + 2, here + 1, here + 3, here + 2);
      });
    });
    Object.entries(fields).forEach(([name, values]) => {
      const width = name === 'aLook' ? SIDES.length : XYZ;
      const kept = this.geometry.getAttribute(name) as BufferAttribute | undefined;
      if (kept?.array.length === values.length) {
        kept.array.set(values);
        kept.needsUpdate = true;
      } else {
        this.geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), width));
      }
    });
    if (this.geometry.index?.count !== index.length) this.geometry.setIndex(index);
  }
}
