import {
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  Mesh,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import type { Camera, WebGLRenderer } from 'three';
import { smoothstep } from '@core/math';
import type { AssemblyState, Plan, Point } from '../../../ids';
import {
  LADDER_AT,
  LADDER_HEIGHTS_M,
  METRES_PER_KM,
  planDistance,
  windAt,
  windLadder,
} from '../../../model';
import { distanceText } from '../../../ui/format';
import { LAYERS } from '../../constants';
import type { Thing, ThingContext } from '../thing';
import { Written } from '../written';
import { ARROW_FRAGMENT, ARROW_VERTEX } from './airShader';
import { PixelLines } from './lines';
import { GLOWING, fitPixel, strip } from './strips';

const METRES_PER_MS = 145;
const SHORTEST_M = 750;
const POLE_OVER_M = 500;
const PIECES = 1;
const ALONG = 4;
const MARKS_KM = [2, 4, 6] as const;
const TICK = { lengthM: 420, px: 1.8, share: 0.95 } as const;
const ARRIVED_M = { from: 14_000, to: 26_000 } as const;
const READABLE = 0.6;
const ROOM_PX = 60;

function beside(km: number, [acrossX, acrossZ]: Plan, asideM: number): Point {
  const [x, z] = LADDER_AT;
  return [x + acrossX * asideM, km * METRES_PER_KM, z + acrossZ * asideM];
}

function arrowsFrom(groundM: number): readonly number[] {
  const [x, z] = LADDER_AT;
  return [x, groundM, z, ...LADDER_HEIGHTS_M.flatMap((heightM) => [x, heightM, z])];
}

export class WindLadder implements Thing {
  readonly root = new Group();
  private readonly pixel = new Vector2(1, 1);
  private readonly share = { value: 1 };
  private readonly along: InstancedBufferAttribute;
  private readonly arrows: Mesh<ReturnType<typeof strip>, ShaderMaterial>;
  private readonly ticks = new PixelLines('ladderTicks', MARKS_KM.length);
  private readonly numbers = MARKS_KM.map((km) => new Written(() => distanceText(km), 'left'));
  private readonly size = new Vector2();
  private readonly spot = new Vector3();
  private shearMs = -1;

  constructor({ landAt }: ThingContext) {
    const ground = landAt(...LADDER_AT);
    const top = Math.max(...LADDER_HEIGHTS_M) + POLE_OVER_M;
    const geometry = strip(PIECES);
    const along = new Float32Array((LADDER_HEIGHTS_M.length + 1) * ALONG);
    along.set([0, top - ground, 0, 1]);
    this.along = new InstancedBufferAttribute(along, ALONG);
    const from = new Float32Array(arrowsFrom(ground));
    geometry.setAttribute('aFrom', new InstancedBufferAttribute(from, 3));
    geometry.setAttribute('aAlong', this.along);
    geometry.instanceCount = LADDER_HEIGHTS_M.length + 1;
    const material = new ShaderMaterial({
      ...GLOWING,
      side: DoubleSide,
      vertexShader: ARROW_VERTEX,
      fragmentShader: ARROW_FRAGMENT,
      uniforms: { uPixel: { value: this.pixel }, uShare: this.share },
    });
    this.arrows = new Mesh(geometry, material);
    this.arrows.frustumCulled = false;
    this.arrows.raycast = () => undefined;
    this.arrows.renderOrder = LAYERS.marks;
    this.arrows.onBeforeRender = (renderer, _scene, camera) => {
      fitPixel(this.pixel, renderer);
      this.seenFrom(renderer, camera);
    };
    this.root.name = 'windLadder';
    this.root.add(this.arrows, this.ticks.mesh, ...this.numbers.map(({ object }) => object));
  }

  take({ air }: AssemblyState): void {
    this.root.visible = air.ladder;
    if (!air.ladder || air.shearMs === this.shearMs) return;
    this.shearMs = air.shearMs;
    windLadder(air.shearMs).forEach(({ along, speedMs }, step) => {
      const long = Math.max(speedMs * METRES_PER_MS, SHORTEST_M) / Math.max(speedMs, 1e-3);
      this.along.setXYZW(step + 1, along[0] * long, 0, along[1] * long, 0);
    });
    this.along.needsUpdate = true;
  }

  update(): boolean {
    return false;
  }

  dispose(): void {
    this.numbers.forEach((number) => number.dispose());
    this.ticks.dispose();
    this.arrows.geometry.dispose();
    this.arrows.material.dispose();
  }

  private seenFrom(renderer: WebGLRenderer, camera: Camera): void {
    const { elements } = camera.matrixWorld;
    const away = planDistance([elements[12], elements[14]], LADDER_AT);
    this.share.value = smoothstep(away, ARRIVED_M.from, ARRIVED_M.to);
    this.ticks.share = this.share.value;
    const flat = Math.hypot(elements[0], elements[2]) || 1;
    const across: Plan = [elements[0] / flat, elements[2] / flat];
    const isTight = this.roomPx(renderer, camera) < ROOM_PX;
    this.ticks.draw(
      MARKS_KM.map((km) => ({
        ...TICK,
        from: beside(km, across, 0),
        to: beside(km, across, -TICK.lengthM),
      })),
    );
    this.numbers.forEach((number, mark) => {
      const km = MARKS_KM[mark];
      const aside = isTight ? this.arrowReachM(km, across) + TICK.lengthM : -TICK.lengthM;
      number.object.visible = this.share.value > READABLE;
      number.object.position.set(...beside(km, across, aside));
      number.stand(isTight ? 'right' : 'left');
    });
  }

  private roomPx(renderer: WebGLRenderer, camera: Camera): number {
    const [x, z] = LADDER_AT;
    const { width } = renderer.getSize(this.size);
    return ((this.spot.set(x, 0, z).project(camera).x + 1) / 2) * width;
  }

  private arrowReachM(km: number, [acrossX, acrossZ]: Plan): number {
    const [east, south] = windAt(km * METRES_PER_KM, this.shearMs);
    return Math.max(0, east * acrossX + south * acrossZ) * METRES_PER_MS;
  }
}
