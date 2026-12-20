import { BoxGeometry, Color, Float32BufferAttribute, MeshBasicMaterial } from 'three';
import type { BufferGeometry, Mesh } from 'three';
import type { Scheme } from '@core/theme';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';
import { schemeColors } from '../../../theme';
import { meshOf, owned, WORLD_GROUP } from '../context';
import type { PartContext } from '../context';
import { POOLS, ROOF } from './hall';
import { merged, rod } from './shapes';
import { DITHER, inject } from './xray';

const TRUSS = { pitch: 6, first: 6, count: 7, panel: 2, chord: 0.16, web: 0.035 } as const;
const PURLIN = { xs: [-10, -6, -2, 2, 6, 10], size: 0.09 } as const;
const RAIL = { xs: [-5, 0, 5], width: 0.1 } as const;
const TONE: Readonly<Record<Scheme, { base: string; high: string; warm: number }>> = {
  dark: { base: '#17181b', high: '#33353a', warm: 0.45 },
  light: { base: '#a9adb2', high: '#9ea2a8', warm: 0.12 },
};
const COLUMN = 0.3;
const LAMP_REACH = 3.2;
const FADE = { from: ROOF.bottom - 0.6, to: ROOF.bottom + 0.3 } as const;

const FRAGMENT_BODY = /* glsl */ `
if (worldDither(gl_FragCoord.xy) < smoothstep(${glslFloat(FADE.from, 2)}, ${glslFloat(FADE.to, 2)}, cameraPosition.y)) discard;
`;

function bar(size: [number, number, number], centre: [number, number, number]): BufferGeometry {
  const geometry = new BoxGeometry(...size);
  geometry.translate(...centre);
  return geometry;
}

function truss(z: number): BufferGeometry[] {
  const { bottom, depth, span } = ROOF;
  const top = bottom + depth;
  const length = 2 * span;
  const parts = [
    bar([length, TRUSS.chord, TRUSS.chord], [0, bottom, z]),
    bar([length, TRUSS.chord, TRUSS.chord], [0, top, z]),
    ...[-span, span].map((x) => bar([COLUMN, bottom, COLUMN], [x, bottom / 2, z])),
  ];
  const panels = length / TRUSS.panel;
  for (let i = 0; i <= panels; i += 1) {
    const x = -span + i * TRUSS.panel;
    parts.push(rod([x, bottom, z], [x, top, z], TRUSS.web, 4));
    if (i === panels) continue;
    const [low, high] = i % 2 === 0 ? [bottom, top] : [top, bottom];
    parts.push(rod([x, low, z], [x + TRUSS.panel, high, z], TRUSS.web, 4));
  }
  return parts;
}

function frame(): BufferGeometry {
  const { bottom, depth, front, back, span } = ROOF;
  const [length, middle] = [front - back, (front + back) / 2];
  const parts = Array.from({ length: TRUSS.count }, (_, i) =>
    truss(TRUSS.first - i * TRUSS.pitch),
  ).flat();
  PURLIN.xs.forEach((x) =>
    parts.push(bar([PURLIN.size, PURLIN.size, length], [x, bottom + depth + 0.12, middle])),
  );
  RAIL.xs.forEach((x) =>
    parts.push(bar([RAIL.width, ROOF.rail, length], [x, bottom - ROOF.rail / 2, middle])),
  );
  parts.push(...[-span, span].map((x) => bar([0.2, 0.2, length], [x, bottom + depth / 2, middle])));
  return merged(parts);
}

function lampLight(x: number, z: number): number {
  return Math.min(
    1,
    POOLS.reduce((sum, pool) => {
      const reach = ((pool.x - x) ** 2 + (pool.z - z) ** 2) / LAMP_REACH ** 2;
      return sum + pool.glow * Math.exp(-reach);
    }, 0),
  );
}

function shade(geometry: BufferGeometry, scheme: Scheme): BufferGeometry {
  const tone = TONE[scheme];
  const [base, high] = [new Color(tone.base), new Color(tone.high)];
  const warm = new Color(schemeColors(scheme).lightPool);
  const position = geometry.getAttribute('position');
  const values = new Float32Array(position.count * 3);
  const color = new Color();
  for (let i = 0; i < position.count; i += 1) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const low = 1 - Math.min(1, Math.max(0, (y - ROOF.bottom) / ROOF.depth));
    color.copy(base).lerp(high, low);
    color.lerp(warm, lampLight(x, z) * tone.warm * (0.4 + 0.6 * low));
    color.toArray(values, i * 3);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(values, 3));
  return geometry;
}

export function buildRoof(context: PartContext): Mesh {
  const material = new MeshBasicMaterial({ vertexColors: true });
  chainShaderPatch(material, 'hall-roof', (shader) => {
    shader.fragmentShader = inject(shader.fragmentShader, '#include <common>', DITHER);
    shader.fragmentShader = inject(
      shader.fragmentShader,
      '#include <clipping_planes_fragment>',
      FRAGMENT_BODY,
    );
  });
  const roof = meshOf(
    context,
    shade(frame(), context.scheme),
    owned(context, WORLD_GROUP, material),
  );
  roof.name = 'hallRoof';
  return roof;
}
