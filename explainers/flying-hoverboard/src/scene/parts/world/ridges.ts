import { BufferAttribute, BufferGeometry, Color, Mesh } from 'three';
import type { Material } from 'three';
import { FULL_TURN, smoothstep } from '@core/math';
import { riverCentreZ } from '../../../model/layout';
import { profileHeight } from './grid';
import { PALETTE } from './look';
import { fieldNoise } from './noise';

interface Layer {
  radius: number;
  rise: readonly [number, number];
}

const CENTRE_X = 130;
const SEGMENTS = 96;
const LAYERS: readonly Layer[] = [
  { radius: 560, rise: [30, 130] },
  { radius: 820, rise: [80, 210] },
  { radius: 1100, rise: [140, 310] },
  { radius: 1400, rise: [210, 420] },
];
const SHAPE = {
  wavelength: 170,
  octaves: 3,
  seed: 83,
  sink: 12,
  slope: 1.3,
  shoulder: 0.55,
} as const;
const GATE = [110, 320] as const;
const TINT = { foot: 0.7, top: 0.35 } as const;

function rise(layer: Layer, index: number, angle: number): number {
  const along = (angle * layer.radius) / SHAPE.wavelength;
  const ridge =
    1 - Math.abs(2 * fieldNoise(along, index * SHAPE.seed, SHAPE.octaves, SHAPE.seed) - 1);
  return layer.rise[0] + (layer.rise[1] - layer.rise[0]) * ridge;
}

function ring(layer: Layer, index: number, positions: number[], colours: number[]): void {
  const forest = new Color(PALETTE.darkForest);
  const rock = new Color(PALETTE.rock);
  const tint = (share: number) => forest.clone().lerp(rock, share);
  for (let segment = 0; segment <= SEGMENTS; segment += 1) {
    const angle = (segment / SEGMENTS) * FULL_TURN;
    const along = [Math.cos(angle), Math.sin(angle)] as const;
    const point = (radius: number) => {
      const x = CENTRE_X + along[0] * radius;
      const z = riverCentreZ(CENTRE_X) + along[1] * radius;
      return [x, z, profileHeight(z - riverCentreZ(x))] as const;
    };
    const [x, z, ground] = point(layer.radius);
    const height = rise(layer, index, angle) * smoothstep(Math.abs(z - riverCentreZ(x)), ...GATE);
    const foot = point(layer.radius - height * SHAPE.slope);
    const shoulder = point(layer.radius - height * SHAPE.slope * (1 - SHAPE.shoulder));
    positions.push(
      foot[0],
      foot[2] - SHAPE.sink,
      foot[1],
      shoulder[0],
      shoulder[2] + height * SHAPE.shoulder,
      shoulder[1],
      x,
      ground + height,
      z,
    );
    [TINT.foot, TINT.foot + (TINT.top - TINT.foot) * SHAPE.shoulder, TINT.top].forEach((share) =>
      colours.push(...tint(share).toArray()),
    );
  }
}

function ridgeIndex(layers: number): number[] {
  const index: number[] = [];
  const rows = 3;
  const perLayer = (SEGMENTS + 1) * rows;
  for (let layer = 0; layer < layers; layer += 1) {
    for (let segment = 0; segment < SEGMENTS; segment += 1) {
      for (let row = 0; row < rows - 1; row += 1) {
        const a = layer * perLayer + segment * rows + row;
        const b = a + rows;
        index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  return index;
}

export function buildRidges(material: Material): Mesh {
  const positions: number[] = [];
  const colours: number[] = [];
  LAYERS.forEach((layer, index) => ring(layer, index, positions, colours));
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colours), 3));
  geometry.setIndex(ridgeIndex(LAYERS.length));
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, material);
  mesh.name = 'ridges';
  return mesh;
}
