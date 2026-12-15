import { BufferAttribute, BufferGeometry, Color, Mesh } from 'three';
import type { Material } from 'three';
import { FULL_TURN, smoothstep, toRadians } from '@core/math';
import { riverCentreZ } from '../../../model/layout';
import { profileHeight } from './grid';
import { PALETTE } from './look';
import { fieldNoise } from './noise';

interface Layer {
  radius: number;
  lift: readonly [number, number];
}

const CENTRE_X = 60;
const SEGMENTS = 160;
const ROWS = 3;
const LAYERS: readonly Layer[] = [
  { radius: 650, lift: [1.5, 5] },
  { radius: 950, lift: [2.5, 7] },
  { radius: 1300, lift: [3.5, 8.5] },
];
const SHAPE = {
  wavelength: 120,
  octaves: 4,
  sharpness: 1.4,
  seed: 83,
  sink: 12,
  slope: 1.3,
  shoulder: 0.55,
} as const;
const GATE = [60, 420] as const;
const TINT = { foot: 0.7, top: 0.35, haze: 0.22 } as const;

function rise(layer: Layer, index: number, angle: number): number {
  const reach = layer.radius / SHAPE.wavelength;
  const x = Math.cos(angle) * reach + index * SHAPE.seed;
  const crest =
    1 - Math.abs(2 * fieldNoise(x, Math.sin(angle) * reach, SHAPE.octaves, SHAPE.seed) - 1);
  const lift = layer.lift[0] + (layer.lift[1] - layer.lift[0]) * crest ** SHAPE.sharpness;
  return layer.radius * Math.tan(toRadians(lift));
}

function ring(layer: Layer, index: number, positions: number[], colours: number[]): void {
  const forest = new Color(PALETTE.darkForest).lerp(new Color(PALETTE.horizon), index * TINT.haze);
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
  const perLayer = (SEGMENTS + 1) * ROWS;
  for (let layer = 0; layer < layers; layer += 1) {
    for (let segment = 0; segment < SEGMENTS; segment += 1) {
      for (let row = 0; row < ROWS - 1; row += 1) {
        const a = layer * perLayer + segment * ROWS + row;
        const b = a + ROWS;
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
