import { Color, DoubleSide, Float32BufferAttribute, MeshBasicMaterial, Vector3 } from 'three';
import type { BufferGeometry, ColorRepresentation, Mesh } from 'three';
import { lerp } from '@core/math';
import { COFFEE_LIGHTS } from '../../lighting';
import { applyCut } from '../cut';
import { registered, trackedMesh } from '../context';
import type { PartContext } from '../context';

const SHADE = { ambient: 0.62, key: 0.3, fill: 0.12, low: 0.84, high: 1.04 } as const;
const KEY = new Vector3(...COFFEE_LIGHTS.key.direction).normalize();
const FILL = new Vector3(...COFFEE_LIGHTS.fill.direction).normalize();
const normal = new Vector3();

export function bakedShade(
  geometry: BufferGeometry,
  base: ColorRepresentation,
  height: number,
): BufferGeometry {
  const tone = new Color(base);
  const normals = geometry.getAttribute('normal');
  const positions = geometry.getAttribute('position');
  const colors: number[] = [];
  for (let index = 0; index < normals.count; index += 1) {
    normal.fromBufferAttribute(normals, index);
    const light =
      SHADE.ambient +
      SHADE.key * Math.max(0, normal.dot(KEY)) +
      SHADE.fill * Math.max(0, normal.dot(FILL));
    const shade = light * lerp(SHADE.low, SHADE.high, positions.getY(index) / height);
    colors.push(tone.r * shade, tone.g * shade, tone.b * shade);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

export function interiorMesh(context: PartContext, group: string, geometry: BufferGeometry): Mesh {
  const material = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  applyCut(registered(context, group, material), 'shell');
  return trackedMesh(context, geometry, material);
}
