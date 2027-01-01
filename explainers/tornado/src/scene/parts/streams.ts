import {
  CustomBlending,
  DataTexture,
  DoubleSide,
  FloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Float32BufferAttribute,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RGBAFormat,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import type { IUniform, WebGLRenderer } from 'three';
import { seededRandom } from '@core/random';
import { LAYERS } from '../constants';
import { airPaths } from '../geometry/airPaths';
import type { AirPaths } from '../geometry/airPaths';
import { STREAM_FRAGMENT, STREAM_VERTEX } from '../shaders/streamShader';
import type { Quality } from './clouds';
import type { SkyState, StormState } from './skyState';

const RIBBONS = {
  software: { flow: 700, ring: 60, pieces: 8 },
  small: { flow: 1500, ring: 110, pieces: 12 },
  full: { flow: 3400, ring: 180, pieces: 18 },
} as const satisfies Record<Quality, { flow: number; ring: number; pieces: number }>;
const KINDS = { warm: 0, cool: 1, ring: 2 } as const;
const LENGTHS = { warm: 1, cool: 0.8 } as const;
const SEED = 41;
const SHEAR_STEP_MS = 1;
const HEIGHT_STEP_M = 50;

function ribbon(pieces: number): InstancedBufferGeometry {
  const places = Array.from({ length: pieces + 1 }, (_, n) => [
    [n / pieces, -1, 0],
    [n / pieces, 1, 0],
  ]).flat(2);
  const faces = Array.from({ length: pieces }, (_, n) =>
    [0, 1, 2, 2, 1, 3].map((at) => at + n * 2),
  );
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(places, 3));
  geometry.setIndex(faces.flat());
  return geometry;
}

function wayOf({ shearMs, baseM, topM }: StormState): string {
  return [shearMs / SHEAR_STEP_MS, baseM / HEIGHT_STEP_M, topM / HEIGHT_STEP_M]
    .map(Math.round)
    .join();
}

function picked({ kinds, rows }: AirPaths, flow: number, ring: number): readonly number[] {
  const flows = Array.from({ length: flow }, (_, index) => {
    const row = index % rows;
    return [KINDS[kinds[row]], row, LENGTHS[kinds[row]]];
  });
  return [...flows, ...Array.from({ length: ring }, () => [KINDS.ring, 0, 1])].flat();
}

export class Streams {
  readonly mesh: Mesh;
  private readonly geometry: InstancedBufferGeometry;
  private readonly material: ShaderMaterial;
  private readonly paths: DataTexture;
  private readonly shown = new Vector3();
  private readonly pixel = new Vector2(1, 1);
  private way: string;

  constructor(quality: Quality, { storm }: SkyState, shared: Record<string, IUniform>) {
    const { flow, ring, pieces } = RIBBONS[quality];
    const random = seededRandom(SEED);
    const paths = airPaths(storm);
    this.way = wayOf(storm);
    this.paths = new DataTexture(paths.places, paths.points, paths.rows, RGBAFormat, FloatType);
    this.paths.needsUpdate = true;
    this.geometry = ribbon(pieces);
    this.geometry.instanceCount = flow + ring;
    const seeds = Float32Array.from({ length: (flow + ring) * 4 }, random);
    this.geometry.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 4));
    const kinds = new Float32Array(picked(paths, flow, ring));
    this.geometry.setAttribute('aKind', new InstancedBufferAttribute(kinds, 3));
    this.material = new ShaderMaterial({
      vertexShader: STREAM_VERTEX,
      fragmentShader: STREAM_FRAGMENT,
      uniforms: {
        ...shared,
        uPaths: { value: this.paths },
        uShown: { value: this.shown },
        uPixel: { value: this.pixel },
        uBase: { value: storm.baseM },
      },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      toneMapped: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    });
    this.mesh = new Mesh(this.geometry, this.material);
    this.mesh.name = 'streams';
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => undefined;
    this.mesh.renderOrder = LAYERS.streams;
    this.mesh.onBeforeRender = (renderer) => this.fit(renderer);
  }

  take({ storm, air }: SkyState): void {
    this.shown.set(air.warm, air.cool, air.ring);
    this.mesh.visible = Math.max(air.warm, air.cool, air.ring) > 0;
    this.material.uniforms.uBase.value = storm.baseM;
    if (!this.mesh.visible || wayOf(storm) === this.way) return;
    this.way = wayOf(storm);
    this.paths.image.data?.set(airPaths(storm).places);
    this.paths.needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.paths.dispose();
  }

  private fit(renderer: WebGLRenderer): void {
    const target = renderer.getRenderTarget();
    if (target) this.pixel.set(target.width, target.height);
    else renderer.getDrawingBufferSize(this.pixel);
    this.pixel.set(2 / this.pixel.x, 2 / this.pixel.y);
  }
}
