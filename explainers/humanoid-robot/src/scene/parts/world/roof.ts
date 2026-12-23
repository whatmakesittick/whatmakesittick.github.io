import { Color, Float32BufferAttribute, MeshBasicMaterial } from 'three';
import type { BufferGeometry, Mesh } from 'three';
import { clamp } from '@core/math';
import { registered, meshOf } from '@core/scene/meshes';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { schemeColors } from '../../../theme';
import { WORLD_GROUP } from '../context';
import type { PartContext } from '../context';
import { POOLS } from './hall';
import { block, merged, rod } from './shapes';
import { dissolve } from './xray';

const BOTTOM = 6.5;
const DEPTH = 1.1;
const RAIL = 0.14;
const SPAN = 12;
const FRONT = 8;
const BACK = -32;
export const CEILING_HEIGHT = BOTTOM - RAIL;
const TRUSS_PITCH = 6;
const TRUSSES = 7;
const PANEL = 2;
const CHORD = 0.16;
const WEB = 0.035;
const COLUMN = 0.3;
const PURLIN = 0.09;
const EDGE = 0.2;
const TONE = {
  dark: ['#17181b', '#33353a', 0.45],
  light: ['#a9adb2', '#9ea2a8', 0.12],
} as const;
const LAMP_REACH = 3.2;
const CAMERA_FADE = 'smoothstep(5.90, 6.80, cameraPosition.y)';

function truss(z: number): BufferGeometry[] {
  const top = BOTTOM + DEPTH;
  const parts = [
    block([2 * SPAN, CHORD, CHORD], [0, BOTTOM, z]),
    block([2 * SPAN, CHORD, CHORD], [0, top, z]),
    ...[-SPAN, SPAN].map((x) => block([COLUMN, BOTTOM, COLUMN], [x, BOTTOM / 2, z])),
  ];
  for (let x = -SPAN, low = true; x <= SPAN; x += PANEL, low = !low) {
    parts.push(rod([x, BOTTOM, z], [x, top, z], WEB, 4));
    if (x < SPAN) {
      parts.push(rod([x, low ? BOTTOM : top, z], [x + PANEL, low ? top : BOTTOM, z], WEB, 4));
    }
  }
  return parts;
}

function frame(): BufferGeometry {
  const [length, middle] = [FRONT - BACK, (FRONT + BACK) / 2];
  const along = (width: number, height: number, x: number, y: number) =>
    block([width, height, length], [x, y, middle]);
  return merged([
    ...Array.from({ length: TRUSSES }, (_, i) => truss(TRUSS_PITCH - i * TRUSS_PITCH)).flat(),
    ...[-10, -6, -2, 2, 6, 10].map((x) => along(PURLIN, PURLIN, x, BOTTOM + DEPTH + 0.12)),
    ...[-5, 0, 5].map((x) => along(0.1, RAIL, x, BOTTOM - RAIL / 2)),
    ...[-SPAN, SPAN].map((x) => along(EDGE, EDGE, x, BOTTOM + DEPTH / 2)),
  ]);
}

function shade(geometry: BufferGeometry, context: PartContext): BufferGeometry {
  const [top, bottom, warmth] = TONE[context.scheme];
  const [upper, lower] = [new Color(top), new Color(bottom)];
  const warm = new Color(schemeColors(context.scheme).lightPool);
  const position = geometry.getAttribute('position');
  const color = new Color();
  const values: number[] = [];
  for (let i = 0; i < position.count; i += 1) {
    const [x, z] = [position.getX(i), position.getZ(i)];
    const low = 1 - clamp((position.getY(i) - BOTTOM) / DEPTH, 0, 1);
    const lamp = POOLS.reduce(
      (sum, pool) =>
        sum + pool.glow * Math.exp(-(((pool.x - x) ** 2 + (pool.z - z) ** 2) / LAMP_REACH ** 2)),
      0,
    );
    color.copy(upper).lerp(lower, low);
    color.lerp(warm, Math.min(1, lamp) * warmth * (0.4 + 0.6 * low));
    values.push(...color.toArray());
  }
  return geometry.setAttribute('color', new Float32BufferAttribute(values, 3));
}

export function buildRoof(context: PartContext): Mesh {
  const material = new MeshBasicMaterial({ vertexColors: true });
  chainShaderPatch(material, 'hall-roof', (shader) => {
    shader.fragmentShader = dissolve(shader.fragmentShader, '', CAMERA_FADE);
  });
  return meshOf(context, shade(frame(), context), registered(context, WORLD_GROUP, material));
}
