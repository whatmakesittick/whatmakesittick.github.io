import { CylinderGeometry, SphereGeometry } from 'three';
import type { BufferGeometry, Mesh } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { finishMesh } from '@core/scene/meshes';
import { FINISHES } from '../finishes';
import { block, joined, painted, rod } from '../geometry/build';
import type { PartContext } from './context';
import { insertAfter } from './shaderInserts';

const TONES = {
  dome: '#eef3f8',
  skirt: '#c6d0db',
  pad: '#5a6470',
  lamp: '#ffd9a0',
  hut: '#aeb8c4',
} as const;

const DOMES: readonly (readonly [x: number, z: number, radius: number])[] = [
  [0, -0.04, 0.35],
  [-0.68, 0.06, 0.23],
  [0.68, 0.06, 0.23],
  [-0.38, 0.62, 0.23],
  [0.38, 0.62, 0.23],
  [-0.4, -0.62, 0.23],
  [0.4, -0.62, 0.23],
];

const SHADE = 'reflectedLight.directDiffuse *= .28;\nreflectedLight.directSpecular *= .15;';
const LAMPLIGHT = /* glsl */ `
totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(.46, .25, .10), vec3(.045, .07, .12), smoothstep(.0, .5, vHeight));
`;

function dome([x, z, radius]: (typeof DOMES)[number]): BufferGeometry[] {
  const lift = radius * 0.72;
  return [
    painted(
      new CylinderGeometry(radius * 0.72, radius * 0.78, lift, 20).translate(x, lift / 2, z),
      TONES.skirt,
    ),
    painted(new SphereGeometry(radius, 26, 16).translate(x, lift + radius * 0.55, z), TONES.dome),
  ];
}

function stationGeometry(): BufferGeometry {
  const pad = painted(new CylinderGeometry(1.16, 1.22, 0.06, 36).translate(0, 0.0, 0), TONES.pad);
  const lamps = Array.from({ length: 10 }, (_, index) => {
    const angle = (index / 10) * Math.PI * 2;
    const [x, z] = [Math.cos(angle) * 1.08, Math.sin(angle) * 1.08];
    return rod(TONES.lamp, [x, 0.03, z], [x, 0.12, z], 0.02);
  });
  return joined([
    pad,
    ...DOMES.flatMap(dome),
    block(TONES.hut, [0, 0.1, 0.98], [0.42, 0.16, 0.2]),
    ...lamps,
  ]);
}

export function buildStation(context: PartContext): Mesh {
  const mesh = finishMesh(context, stationGeometry(), 'station', FINISHES.domes);
  const material = context.materials.get('station', FINISHES.domes);
  chainShaderPatch(material, 'station', (shader) => {
    shader.vertexShader = insertAfter(
      shader.vertexShader,
      ['common', 'varying float vHeight;'],
      ['begin_vertex', 'vHeight = position.y;'],
    );
    shader.fragmentShader = insertAfter(
      shader.fragmentShader,
      ['common', 'varying float vHeight;'],
      ['lights_fragment_begin', SHADE],
      ['emissivemap_fragment', LAMPLIGHT],
    );
  });
  return mesh;
}
