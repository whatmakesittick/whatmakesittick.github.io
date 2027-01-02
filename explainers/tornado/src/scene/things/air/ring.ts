import {
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector4,
} from 'three';
import type { BufferGeometry, Camera, IUniform, WebGLRenderer } from 'three';
import { FULL_TURN, smoothstep, wrapInto } from '@core/math';
import type { AssemblyState } from '../../../ids';
import { RING_RANGE, ringAt } from '../../../model';
import { metresText, windText } from '../../../ui/format';
import { LAYERS } from '../../constants';
import { Follower } from '../follower';
import type { Thing, ThingContext } from '../thing';
import { Written } from '../written';
import {
  BAND_FRAGMENT,
  BAND_VERTEX,
  DUST_FRAGMENT,
  DUST_VERTEX,
  FLOW_FRAGMENT,
  FLOW_VERTEX,
  OUTLINE_FRAGMENT,
  OUTLINE_VERTEX,
} from './ringShader';
import { GLOWING, fitPixel, strip } from './strips';

const FOLLOWS_S = 0.14;
const LEVEL = { spots: 32, liftM: 3 } as const;
const BAND = { around: 128, up: 10, reach: 1.3 } as const;
const ARROWS = { count: 12, pieces: 24, longM: 330, grows: 0.5, scatter: 0.618 } as const;
const OUTLINE = { pieces: 180, kinds: [0, 1], besideNear: 1.75 } as const;
const DUST = { around: 96, up: 8, shells: 3 } as const;
const FAST_M = { from: 460, to: 250 } as const;
const SPEED_ASIDE = { uptoPx: 480, turn: 0.75 } as const;
const TURNS_KEPT = 50;
const SPEED_STYLE = { fontSize: '15px', fontWeight: '700', color: '#ffffff' } as const;

const SLOWEST = ringAt(RING_RANGE.max);

function arrows(): BufferGeometry {
  const geometry = strip(ARROWS.pieces);
  const marks = Array.from({ length: ARROWS.count }, (_, n) => [
    n / ARROWS.count,
    (n * ARROWS.scatter) % 1,
  ]);
  geometry.setAttribute('aMark', new InstancedBufferAttribute(new Float32Array(marks.flat()), 2));
  geometry.instanceCount = ARROWS.count;
  return geometry;
}

function outline(): BufferGeometry {
  const geometry = strip(OUTLINE.pieces);
  const kinds = new Float32Array(OUTLINE.kinds);
  geometry.setAttribute('aKind', new InstancedBufferAttribute(kinds, 1));
  geometry.instanceCount = kinds.length;
  return geometry;
}

function shells(): BufferGeometry {
  const { index, attributes } = sheet(DUST.around, DUST.up);
  const geometry = new InstancedBufferGeometry();
  const own = new Float32Array(Array.from({ length: DUST.shells }, (_, shell) => shell));
  geometry.setIndex(index);
  geometry.setAttribute('position', attributes.position);
  geometry.setAttribute('aShell', new InstancedBufferAttribute(own, 1));
  geometry.instanceCount = DUST.shells;
  return geometry;
}

function sheet(around: number, up: number): PlaneGeometry {
  return new PlaneGeometry(1, 1, around, up).translate(0.5, 0.5, 0);
}

export function arrowLengthM(speedMs: number): number {
  return ARROWS.longM * (speedMs / SLOWEST.speedMs) ** ARROWS.grows;
}

export class AirRing implements Thing {
  readonly root = new Group();
  private readonly pixel = new Vector2(1, 1);
  private readonly size = new Vector2();
  private readonly ring = new Vector4(SLOWEST.radiusM, SLOWEST.highM, 0, 0);
  private readonly start = new Vector2(SLOWEST.radiusM, 0);
  private readonly turned = { value: 0 };
  private readonly ground = { value: 0 };
  private readonly fast = { value: 0 };
  private readonly long = { value: 1 };
  private readonly landAt: ThingContext['landAt'];
  private readonly meshes: readonly Mesh<BufferGeometry, ShaderMaterial>[];
  private readonly dust: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly radius: Follower;
  private readonly startText = new Written(() => metresText(SLOWEST.radiusM), 'right');
  private readonly speedText: Written;
  private shownMs = SLOWEST.speedMs;
  private speedMs = SLOWEST.speedMs;
  private level: { readonly x: number; readonly z: number; readonly up: number } | null = null;

  constructor({ shared, landAt, stillness }: ThingContext) {
    this.landAt = landAt;
    this.radius = new Follower(RING_RANGE.max, stillness ? 0 : FOLLOWS_S);
    this.speedText = new Written(() => windText(this.shownMs), 'below', SPEED_STYLE);
    this.root.name = 'airRing';
    this.root.visible = false;
    const uniforms = {
      uNoise: shared.uNoise,
      uPixel: { value: this.pixel },
      uRing: { value: this.ring },
      uStart: { value: this.start },
      uTurned: this.turned,
      uGround: this.ground,
      uFast: this.fast,
      uLong: this.long,
    };
    const band = sheet(BAND.around, BAND.up).scale(1, BAND.reach, 1);
    this.dust = glowing(shells(), DUST_VERTEX, DUST_FRAGMENT, uniforms);
    this.meshes = [
      glowing(outline(), OUTLINE_VERTEX, OUTLINE_FRAGMENT, uniforms),
      glowing(band, BAND_VERTEX, BAND_FRAGMENT, uniforms),
      this.dust,
      glowing(arrows(), FLOW_VERTEX, FLOW_FRAGMENT, uniforms),
    ];
    this.meshes[0].material.depthTest = false;
    this.meshes.forEach((mesh, index) => {
      mesh.renderOrder = LAYERS.marks + index / this.meshes.length;
    });
    this.meshes[0].onBeforeRender = (renderer, _scene, camera) => {
      fitPixel(this.pixel, renderer);
      this.write(renderer, camera);
    };
    this.root.add(...this.meshes, this.startText.object, this.speedText.object);
  }

  take({ ring, tornado }: AssemblyState): void {
    const arrives = !this.root.visible;
    this.root.visible = ring !== null;
    if (!ring) return;
    const [x, z] = tornado.foot;
    this.ring.z = x;
    this.ring.w = z;
    this.ground.value = this.levelAt(x, z);
    this.shownMs = ring.speedMs;
    this.speedText.write();
    if (arrives) this.radius.jump(ring.radiusM);
    else this.radius.aim(ring.radiusM);
    this.draw();
  }

  update(stormSeconds: number, _tornadoSeconds: number, seconds: number): boolean {
    if (!this.root.visible) return false;
    const isDrawn = this.radius.update(seconds);
    if (isDrawn) this.draw();
    if (stormSeconds > 0) {
      const turns = (this.speedMs * stormSeconds) / (FULL_TURN * this.radius.value);
      this.turned.value = wrapInto(this.turned.value + turns, TURNS_KEPT);
    }
    return isDrawn || stormSeconds > 0;
  }

  dispose(): void {
    this.startText.dispose();
    this.speedText.dispose();
    this.meshes.forEach(({ geometry, material }) => {
      geometry.dispose();
      material.dispose();
    });
  }

  private levelAt(x: number, z: number): number {
    if (this.level && this.level.x === x && this.level.z === z) return this.level.up;
    const spots = Array.from({ length: LEVEL.spots }, (_, n) => {
      const turn = (n / LEVEL.spots) * FULL_TURN;
      const out = RING_RANGE.max;
      return this.landAt(x + Math.cos(turn) * out, z + Math.sin(turn) * out);
    });
    this.level = { x, z, up: Math.max(this.landAt(x, z), ...spots) + LEVEL.liftM };
    return this.level.up;
  }

  private draw(): void {
    const { radiusM, highM, speedMs } = ringAt(this.radius.value);
    this.ring.x = radiusM;
    this.ring.y = highM;
    this.speedMs = speedMs;
    this.fast.value = smoothstep(FAST_M.from - radiusM, 0, FAST_M.from - FAST_M.to);
    this.long.value = arrowLengthM(speedMs);
    this.dust.visible = this.fast.value > 0;
  }

  private write(renderer: WebGLRenderer, camera: Camera): void {
    const { x: radiusM, z, w } = this.ring;
    const { x: width, y: height } = renderer.getSize(this.size);
    const isSmall = Math.min(width, height) <= SPEED_ASIDE.uptoPx;
    const { elements } = camera.matrixWorld;
    const near = Math.atan2(w - elements[14], elements[12] - z);
    this.start.y = near + OUTLINE.besideNear;
    this.place(this.startText, this.start.y, SLOWEST.radiusM);
    if (isSmall) this.place(this.speedText, near + SPEED_ASIDE.turn, SLOWEST.radiusM);
    else this.place(this.speedText, near, radiusM);
    this.speedText.stand(isSmall ? 'right' : 'below');
  }

  private place({ object }: Written, angle: number, outM: number): void {
    const { z: x, w: z } = this.ring;
    object.position.set(x + Math.cos(angle) * outM, this.ground.value, z - Math.sin(angle) * outM);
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
