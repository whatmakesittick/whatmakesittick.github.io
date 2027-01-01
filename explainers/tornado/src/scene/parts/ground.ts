import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  PlaneGeometry,
  RepeatWrapping,
  ShaderMaterial,
  Texture,
  Vector2,
} from 'three';
import type { IUniform } from 'three';
import { seededRandom } from '@core/random';
import { ResourceTracker } from '@core/scene/resources';
import { buildFarm, buildTrees } from '../geometry/farm';
import { landGeometry } from '../geometry/land';
import type { Pictures } from '../geometry/pictures';
import {
  DEBRIS_VERTEX,
  GRASS_FRAGMENT,
  GRASS_VERTEX,
  GROUND_FRAGMENT,
  GROUND_VERTEX,
  THING_FRAGMENT,
  THING_VERTEX,
  TREE_FRAGMENT,
  TREE_VERTEX,
  WIRE_FRAGMENT,
  WIRE_VERTEX,
} from '../shaders/groundShader';
import type { Quality } from './clouds';

export interface Ground {
  readonly root: Group;
  hang(pictures: Pictures): void;
  dispose(): void;
}

interface Lawn {
  readonly room: number;
  readonly tufts: number;
  readonly blades: number;
  readonly tall: number;
  readonly wide: number;
  readonly fade: number;
  readonly pieces: number;
}

const LAND_CELLS = { full: 190, small: 130 } as const;
const LAWNS: Readonly<Record<Quality, readonly Lawn[]>> = {
  software: [{ room: 44, tufts: 1600, blades: 6, tall: 0.34, wide: 0.03, fade: 0, pieces: 1 }],
  small: [
    { room: 32, tufts: 2800, blades: 9, tall: 0.26, wide: 0.015, fade: 0, pieces: 2 },
    { room: 125, tufts: 4200, blades: 9, tall: 0.3, wide: 0.05, fade: 12, pieces: 1 },
  ],
  full: [
    { room: 38, tufts: 5200, blades: 12, tall: 0.26, wide: 0.0125, fade: 0, pieces: 2 },
    { room: 165, tufts: 9000, blades: 12, tall: 0.3, wide: 0.036, fade: 14, pieces: 1 },
  ],
};
const SHARPNESS = 8;

function tuft({ blades, wide, pieces }: Lawn, random: () => number): BufferGeometry {
  const places: number[] = [];
  const faces: number[] = [];
  for (let blade = 0; blade < blades; blade += 1) {
    const turn = random() * Math.PI * 2;
    const out = Math.sqrt(random()) * 3.4;
    const [x, z] = [Math.cos(turn) * out, Math.sin(turn) * out];
    const facing = random() * Math.PI * 2;
    const [across, deep] = [Math.cos(facing), Math.sin(facing)];
    const high = 0.55 + 0.45 * random();
    const lean = (random() - 0.5) * 0.5;
    const first = places.length / 3;
    for (let piece = 0; piece < pieces; piece += 1) {
      const up = piece / pieces;
      const half = (wide * (1 - up * 0.45)) / 0.3;
      const drift = lean * up * up;
      [-1, 1].forEach((side) =>
        places.push(
          x + across * half * side - deep * drift,
          up * high,
          z + deep * half * side + across * drift,
        ),
      );
    }
    places.push(x - deep * lean, high, z + across * lean);
    for (let piece = 1; piece < pieces; piece += 1) {
      const low = first + (piece - 1) * 2;
      faces.push(low, low + 1, low + 2, low + 2, low + 1, low + 3);
    }
    const tip = first + pieces * 2;
    faces.push(tip - 2, tip - 1, tip);
  }
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(new Float32Array(places), 3))
    .setIndex(faces);
}

function lawnGeometry(lawn: Lawn, seed: number): InstancedBufferGeometry {
  const random = seededRandom(seed);
  const geometry = new InstancedBufferGeometry();
  const base = tuft(lawn, random);
  geometry.setAttribute('position', base.getAttribute('position'));
  geometry.setIndex(base.getIndex());
  const spots = Float32Array.from({ length: lawn.tufts * 4 }, () => random());
  geometry.setAttribute('aPlace', new InstancedBufferAttribute(spots, 4));
  geometry.instanceCount = lawn.tufts;
  return geometry;
}

const DEBRIS: Readonly<Record<Quality, number>> = { software: 120, small: 260, full: 420 };
const DEBRIS_SEED = 47;

function debrisGeometry(count: number): InstancedBufferGeometry {
  const random = seededRandom(DEBRIS_SEED);
  const box = new BoxGeometry(1, 1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', box.getAttribute('position'));
  geometry.setAttribute('normal', box.getAttribute('normal'));
  geometry.setIndex(box.getIndex());
  const flights = Float32Array.from({ length: count * 4 }, () => random());
  const kinds = new Float32Array(count * 4);
  for (let piece = 0; piece < count; piece += 1) {
    const size = 0.5 + 4 * random() ** 4;
    kinds.set([size, size * (0.12 + 0.5 * random()), random(), random()], piece * 4);
  }
  geometry.setAttribute('aFlight', new InstancedBufferAttribute(flights, 4));
  geometry.setAttribute('aKind', new InstancedBufferAttribute(kinds, 4));
  geometry.instanceCount = count;
  return geometry;
}

function blank(tone: readonly [number, number, number]): DataTexture {
  const texture = new DataTexture(new Uint8Array([...tone, 255]), 1, 1);
  texture.needsUpdate = true;
  return texture;
}

export function buildGround(quality: Quality, shared: Record<string, IUniform>): Ground {
  const tracker = new ResourceTracker();
  const root = new Group();
  root.name = 'ground';
  const pictures = {
    uTurf: { value: tracker.track(blank([110, 96, 62])) as Texture },
    uDirt: { value: tracker.track(blank([179, 151, 114])) as Texture },
  };
  const uView = { value: new Vector2(1, 1) };
  const add = (
    name: string,
    geometry: BufferGeometry,
    shading: {
      vertexShader: string;
      fragmentShader: string;
      side?: typeof DoubleSide;
      transparent?: boolean;
    },
    uniforms: Record<string, IUniform> = {},
  ): Mesh => {
    const material = new ShaderMaterial({
      ...shading,
      toneMapped: false,
      uniforms: { ...shared, ...uniforms },
    });
    const mesh = new Mesh(tracker.track(geometry), tracker.track(material));
    mesh.name = name;
    mesh.frustumCulled = false;
    root.add(mesh);
    return mesh;
  };
  add(
    'land',
    landGeometry(quality === 'full' ? LAND_CELLS.full : LAND_CELLS.small),
    { vertexShader: GROUND_VERTEX, fragmentShader: GROUND_FRAGMENT },
    pictures,
  );
  LAWNS[quality].forEach((lawn, index) =>
    add(
      `grass${index}`,
      lawnGeometry(lawn, 31 + index),
      { vertexShader: GRASS_VERTEX, fragmentShader: GRASS_FRAGMENT, side: DoubleSide },
      { uRoom: { value: lawn.room }, uTall: { value: lawn.tall }, uFade: { value: lawn.fade } },
    ),
  );
  const { things, wires } = buildFarm();
  add('farm', things, { vertexShader: THING_VERTEX, fragmentShader: THING_FRAGMENT });
  const wire = add(
    'wires',
    wires,
    {
      vertexShader: WIRE_VERTEX,
      fragmentShader: WIRE_FRAGMENT,
      side: DoubleSide,
      transparent: true,
    },
    { uView },
  );
  wire.renderOrder = 5;
  wire.onBeforeRender = (renderer) => {
    const target = renderer.getRenderTarget();
    if (target) uView.value.set(target.width, target.height);
    else renderer.getDrawingBufferSize(uView.value);
  };
  const { leaves, hearts, count } = buildTrees();
  const card = new PlaneGeometry(2, 2);
  const trees = new InstancedBufferGeometry();
  trees.setAttribute('position', card.getAttribute('position'));
  trees.setIndex(card.getIndex());
  trees.setAttribute('aLeaf', new InstancedBufferAttribute(leaves, 4));
  trees.setAttribute('aHeart', new InstancedBufferAttribute(hearts, 3));
  trees.instanceCount = count;
  add('trees', trees, { vertexShader: TREE_VERTEX, fragmentShader: TREE_FRAGMENT });
  add('debris', debrisGeometry(DEBRIS[quality]), {
    vertexShader: DEBRIS_VERTEX,
    fragmentShader: GRASS_FRAGMENT,
  });
  return {
    root,
    hang({ turf, dirt }) {
      (
        [
          [pictures.uTurf, turf],
          [pictures.uDirt, dirt],
        ] as const
      ).forEach(([uniform, image]) => {
        const texture = new Texture(image);
        texture.flipY = false;
        texture.wrapS = RepeatWrapping;
        texture.wrapT = RepeatWrapping;
        texture.minFilter = LinearMipmapLinearFilter;
        texture.magFilter = LinearFilter;
        texture.anisotropy = quality === 'software' ? 1 : SHARPNESS;
        texture.needsUpdate = true;
        uniform.value = tracker.track(texture);
        tracker.track({ dispose: () => image.close() });
      });
    },
    dispose() {
      root.removeFromParent();
      tracker.dispose();
    },
  };
}
