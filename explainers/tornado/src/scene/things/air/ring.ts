import {
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector4,
} from 'three';
import type { BufferGeometry, IUniform } from 'three';
import { wrapInto } from '@core/math';
import type { AssemblyState } from '../../../ids';
import { RING_RANGE, ringAt } from '../../../model';
import { LAYERS } from '../../constants';
import type { Thing, ThingContext } from '../thing';
import {
  BAND_FRAGMENT,
  BAND_VERTEX,
  PARCEL_FRAGMENT,
  PARCEL_VERTEX,
  TRACK_FRAGMENT,
  TRACK_VERTEX,
} from './airShader';
import { GLOWING, fitPixel, strip } from './strips';

const GAP_M = 175;
const ROWS = 9;
const BAND = { around: 160, up: 1 } as const;
const PARCEL_PIECES = 8;
const TRACK = { pieces: 220, circles: [1, 0.75, 0.5] } as const;

function parcels(): BufferGeometry {
  const reach = Math.ceil((Math.PI * RING_RANGE.max) / GAP_M) + 1;
  const marks: number[] = [];
  for (let row = 0; row < ROWS; row += 1) {
    const from = ringRadiusOf(row);
    const most = Math.min(reach, Math.ceil((Math.PI * from) / GAP_M) + 1);
    for (let mark = -most; mark <= most; mark += 1) marks.push(mark, row);
  }
  const geometry = strip(PARCEL_PIECES);
  geometry.setAttribute('aMark', new InstancedBufferAttribute(new Float32Array(marks), 2));
  geometry.instanceCount = marks.length / 2;
  return geometry;
}

const ROW_M = 118;

function ringRadiusOf(row: number): number {
  const highest = ringAt(RING_RANGE.min).highM;
  return row ? RING_RANGE.min * Math.sqrt(highest / (row * ROW_M)) : RING_RANGE.max;
}

function track(): BufferGeometry {
  const geometry = strip(TRACK.pieces);
  const kinds = new Float32Array([0, ...TRACK.circles]);
  geometry.setAttribute('aKind', new InstancedBufferAttribute(kinds, 1));
  geometry.instanceCount = kinds.length;
  return geometry;
}

export class AirRing implements Thing {
  readonly root = new Group();
  private readonly pixel = new Vector2(1, 1);
  private readonly ring = new Vector4(1, 1, 0, 0);
  private readonly phase = { value: 0 };
  private readonly ground = { value: 0 };
  private readonly near = { value: 0 };
  private readonly landAt: ThingContext['landAt'];
  private readonly meshes: readonly Mesh<BufferGeometry, ShaderMaterial>[];
  private speedMs = 0;

  constructor({ shared, landAt }: ThingContext) {
    this.landAt = landAt;
    this.root.name = 'airRing';
    const widest = ringAt(RING_RANGE.max);
    const uniforms = {
      uNoise: shared.uNoise,
      uPixel: { value: this.pixel },
      uRing: { value: this.ring },
      uPhase: this.phase,
      uGround: this.ground,
      uNear: this.near,
      uGap: { value: GAP_M },
      uReach: { value: new Vector2(widest.radiusM, widest.highM) },
    };
    const band = new PlaneGeometry(1, 1, BAND.around, BAND.up).translate(0.5, 0.5, 0);
    this.meshes = [
      glowing(track(), TRACK_VERTEX, TRACK_FRAGMENT, uniforms),
      glowing(band, BAND_VERTEX, BAND_FRAGMENT, uniforms),
      glowing(parcels(), PARCEL_VERTEX, PARCEL_FRAGMENT, uniforms),
    ];
    this.meshes.forEach((mesh, index) => {
      mesh.renderOrder = LAYERS.marks + index / this.meshes.length;
      mesh.onBeforeRender = (renderer, _scene, camera) => {
        fitPixel(this.pixel, renderer);
        const [x, z] = [
          camera.matrixWorld.elements[12] - this.ring.z,
          camera.matrixWorld.elements[14] - this.ring.w,
        ];
        this.near.value = Math.atan2(-z, x);
      };
    });
    this.root.add(...this.meshes);
  }

  take({ ring, tornado }: AssemblyState): void {
    this.root.visible = ring !== null;
    if (!ring) return;
    const [x, z] = tornado.foot;
    this.ring.set(ring.radiusM, ring.highM, x, z);
    this.ground.value = this.landAt(x, z);
    this.speedMs = ring.speedMs;
  }

  update(stormSeconds: number): boolean {
    if (!this.root.visible || stormSeconds <= 0) return false;
    this.phase.value = wrapInto(this.phase.value + this.speedMs * stormSeconds, GAP_M);
    return true;
  }

  dispose(): void {
    this.meshes.forEach(({ geometry, material }) => {
      geometry.dispose();
      material.dispose();
    });
  }
}

function glowing(
  geometry: BufferGeometry,
  vertexShader: string,
  fragmentShader: string,
  uniforms: Record<string, IUniform>,
): Mesh<BufferGeometry, ShaderMaterial> {
  const mesh = new Mesh(
    geometry,
    new ShaderMaterial({ ...GLOWING, side: DoubleSide, vertexShader, fragmentShader, uniforms }),
  );
  mesh.frustumCulled = false;
  mesh.raycast = () => undefined;
  return mesh;
}
