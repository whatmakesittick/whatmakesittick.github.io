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
  Vector4,
} from 'three';
import type { Camera, IUniform, WebGLRenderer } from 'three';
import { clamp } from '@core/math';
import { seededRandom } from '@core/random';
import type { Steps } from '@core/scene/pacing';
import { TOWER, WIND_ALOFT } from '../../model/layout';
import { LAYERS } from '../constants';
import { airPathSteps } from '../geometry/airPaths';
import type { AirPaths, Scheme } from '../geometry/airPaths';
import { STREAM_FRAGMENT, STREAM_VERTEX } from '../shaders/streamShader';
import type { Quality } from './clouds';
import type { SkyState, StormState } from './skyState';

const RIBBONS = {
  software: { flow: 900, ring: 70, sinking: 10, pieces: 8, leastPixels: 1.1 },
  small: { flow: 2600, ring: 130, sinking: 16, pieces: 12, leastPixels: 1.1 },
  full: { flow: 6400, ring: 220, sinking: 24, pieces: 18, leastPixels: 1.05 },
} as const;
type Ribbons = (typeof RIBBONS)[Quality];
const FAMILY_IDS = ['rear', 'rain', 'inflow', 'tornado'] as const;
const SHARES = { inflow: 0.31, tornado: 0.16, rear: 0.27, rain: 0.26 } as const;
const CLOSE = { atM: 30_000, least: 0.3 } as const;
const ENDS = 0.96;
const KINDS = { warm: 0, cool: 1, ring: 2, sinking: 3 } as const;
const LENGTHS = { warm: 1, cool: 0.8 } as const;
const SEED = 41;
const SHEAR_STEP_MS = 1;
const HEIGHT_STEP_M = 50;
const ROWS_PER_FRAME = 10;
const FADE_S = 0.25;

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

interface Way {
  readonly name: string;
  readonly scheme: Scheme;
  readonly storm: StormState;
}

function wayOf(storm: StormState): Way {
  const { shearMs, baseM, topM, gathered } = storm;
  const scheme = gathered > 0.5 ? 'ring' : 'storm';
  const steps = [shearMs / SHEAR_STEP_MS, baseM / HEIGHT_STEP_M, topM / HEIGHT_STEP_M];
  return { name: [scheme, ...steps.map(Math.round)].join(), scheme, storm };
}

function picked({ kinds, families }: AirPaths, { flow, ring, sinking }: Ribbons): number[] {
  const flows = FAMILY_IDS.flatMap((id) => {
    const rows = families.flatMap((own, row) => (own === id ? [row] : []));
    return Array.from({ length: Math.round(flow * SHARES[id]) }, (_, index) => {
      const row = rows[index % rows.length];
      return [KINDS[kinds[row]], row, LENGTHS[kinds[row]]];
    });
  });
  const loose = (count: number, kind: number) => Array.from({ length: count }, () => [kind, 0, 1]);
  return [...flows, ...loose(ring, KINDS.ring), ...loose(sinking, KINDS.sinking)].flat();
}

function pathsFor({ storm, scheme }: Way): [StormState, Scheme] {
  return [storm, scheme];
}

export function firstAir({ storm }: SkyState): Steps<AirPaths> {
  return airPathSteps(...pathsFor(wayOf(storm)));
}

export class Streams {
  readonly mesh: Mesh;
  private readonly geometry: InstancedBufferGeometry;
  private readonly material: ShaderMaterial;
  private readonly paths: DataTexture;
  private readonly shown = new Vector4();
  private readonly pixel = new Vector2(1, 1);
  private readonly stillness: boolean;
  private way: Way;
  private wanted: Way;
  private drawing: { readonly way: Way; readonly steps: Steps<AirPaths> } | null = null;
  private drawn: { readonly way: Way; readonly places: Float32Array } | null = null;
  private air = new Vector4();
  private fade = 1;

  constructor(
    quality: Quality,
    { storm }: SkyState,
    paths: AirPaths,
    shared: Record<string, IUniform>,
    stillness: boolean,
  ) {
    const ribbons = RIBBONS[quality];
    const random = seededRandom(SEED);
    this.stillness = stillness;
    this.way = wayOf(storm);
    this.wanted = this.way;
    this.paths = new DataTexture(paths.places, paths.points, paths.rows, RGBAFormat, FloatType);
    this.paths.needsUpdate = true;
    const kinds = new Float32Array(picked(paths, ribbons));
    const count = kinds.length / 3;
    this.geometry = ribbon(ribbons.pieces);
    this.geometry.instanceCount = count;
    const seeds = Float32Array.from({ length: count * 4 }, random);
    this.geometry.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 4));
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
        uLeast: { value: ribbons.leastPixels },
        uNear: { value: 1 },
        uEnd: { value: storm.anvilM * ENDS },
        uTower: { value: new Vector4(...TOWER.at, ...WIND_ALOFT) },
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
    this.mesh.onBeforeRender = (renderer, _scene, camera) => this.fit(renderer, camera);
  }

  take({ storm, air }: SkyState): void {
    this.air.set(air.warm, air.cool, air.ring, air.sinking);
    this.wanted = wayOf(storm);
    const isShown = Math.max(...this.air.toArray()) > 0;
    if (isShown && !this.mesh.visible) this.fade = this.isCurrent ? 1 : 0;
    this.mesh.visible = isShown;
    this.material.uniforms.uBase.value = storm.baseM;
    this.material.uniforms.uEnd.value = storm.anvilM * ENDS;
    this.shade();
  }

  update(deltaSeconds: number): boolean {
    if (!this.mesh.visible) return false;
    const isFaded = this.fade < 1;
    if (this.isCurrent && !isFaded) return false;
    this.redraw();
    const leaves = this.way.scheme !== this.wanted.scheme;
    const step = this.stillness ? 1 : deltaSeconds / FADE_S;
    this.fade = clamp(this.fade + (leaves ? -step : step), 0, 1);
    this.hang();
    this.shade();
    return true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.paths.dispose();
  }

  private get isCurrent(): boolean {
    return this.way.name === this.wanted.name;
  }

  private shade(): void {
    this.shown.copy(this.air).multiplyScalar(this.fade);
  }

  private redraw(): void {
    if (this.isCurrent && !this.drawing) return;
    this.drawing ??= { way: this.wanted, steps: airPathSteps(...pathsFor(this.wanted)) };
    const { way, steps } = this.drawing;
    const rows = this.stillness ? Infinity : ROWS_PER_FRAME;
    for (let row = 0; row < rows; row += 1) {
      const step = steps.next();
      if (!step.done) continue;
      this.drawn = { way, places: step.value.places };
      this.drawing = null;
      return;
    }
  }

  private hang(): void {
    const { drawn } = this;
    if (!drawn || (drawn.way.scheme !== this.way.scheme && this.fade > 0)) return;
    this.paths.image.data?.set(drawn.places);
    this.paths.needsUpdate = true;
    this.way = drawn.way;
    this.drawn = null;
  }

  private fit(renderer: WebGLRenderer, camera: Camera): void {
    const { uNear } = this.material.uniforms;
    uNear.value = clamp(camera.position.length() / CLOSE.atM, CLOSE.least, 1);
    const target = renderer.getRenderTarget();
    if (target) this.pixel.set(target.width, target.height);
    else renderer.getDrawingBufferSize(this.pixel);
    this.pixel.set(2 / this.pixel.x, 2 / this.pixel.y);
  }
}
