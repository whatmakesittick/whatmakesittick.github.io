import {
  CustomBlending,
  Group,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector4,
} from 'three';
import type { BufferGeometry } from 'three';
import { lerp, smoothstep, toRadians } from '@core/math';
import type { AssemblyState } from '../../../ids';
import { HOUSE, QUIET_GUST_KMH, WIND_IN_HOUSE } from '../../../model';
import { pickup } from '../roadside/pickup';
import { solidMesh } from '../solid';
import type { Thing, ThingContext } from '../thing';
import { placeInYard } from './places';
import { YARD_FRAGMENT, YARD_VERTEX } from './yardShader';

const PATCH = { sizeM: 120, cells: 60, over: [18, 0] } as const;
const PICKUP = { at: [-7.6, 9.2], turnDeg: 24, color: '#33506a' } as const;
const SLIDES = { from: 205, to: 238, farM: 4.5, turnDeg: 62 } as const;
const ROLLS = { from: 244, to: 276, farM: 17, turns: 1.5 } as const;
const FLIES = { from: 296, to: 318, farM: 60 } as const;
const HALF_HIGH_M = 0.95;
const STANDS = { from: 200, to: 215 } as const;
const PORCH = { from: 150, to: 158 } as const;
const MESS = { from: 120, to: 250 } as const;

export class Yard implements Thing {
  readonly root = new Group();
  private readonly patch: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly car: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly tumble = new Group();
  private readonly uniforms = {
    uTruckAt: { value: new Vector4(0, 0, 0, 1) },
    uStands: { value: new Vector2(1, 1) },
    uMess: { value: 0 },
    uBlows: { value: new Vector2(...WIND_IN_HOUSE) },
  };
  private readonly landAt: ThingContext['landAt'];
  private gustKmh = -1;

  constructor({ shared, landAt }: ThingContext) {
    this.landAt = landAt;
    this.root.name = 'yard';
    const { sizeM, cells, over } = PATCH;
    const geometry = new PlaneGeometry(sizeM, sizeM, cells, cells)
      .rotateX(-Math.PI / 2)
      .translate(over[0], 0, over[1]);
    this.patch = new Mesh(
      geometry,
      new ShaderMaterial({
        vertexShader: YARD_VERTEX,
        fragmentShader: YARD_FRAGMENT,
        uniforms: { ...shared, ...this.uniforms },
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
      }),
    );
    this.patch.frustumCulled = false;
    this.car = solidMesh(pickup(PICKUP.color), shared);
    this.car.position.y = -HALF_HIGH_M;
    this.tumble.add(this.car);
    this.root.add(this.patch, this.tumble);
    this.blow(QUIET_GUST_KMH);
  }

  take({ house }: AssemblyState): void {
    this.root.visible = house !== null;
    if (house && house.gustKmh !== this.gustKmh) this.blow(house.gustKmh);
  }

  update(): boolean {
    return false;
  }

  dispose(): void {
    [this.patch, this.car].forEach(({ geometry, material }) => {
      geometry.dispose();
      material.dispose();
    });
  }

  private blow(gustKmh: number): void {
    this.gustKmh = gustKmh;
    const slid = smoothstep(gustKmh, SLIDES.from, SLIDES.to);
    const rolled = smoothstep(gustKmh, ROLLS.from, ROLLS.to);
    const flown = smoothstep(gustKmh, FLIES.from, FLIES.to);
    const far = SLIDES.farM * slid + ROLLS.farM * rolled + FLIES.farM * flown;
    const at = [
      PICKUP.at[0] + WIND_IN_HOUSE[0] * far,
      PICKUP.at[1] + WIND_IN_HOUSE[1] * far,
    ] as const;
    const turn = toRadians(PICKUP.turnDeg + SLIDES.turnDeg * slid);
    const [x, z] = placeInYard(at);
    const roll = rolled * ROLLS.turns * Math.PI;
    const lift = lerp(0, 1.2, 4 * rolled * (1 - rolled)) + 0.06 * Math.abs(Math.sin(roll));
    this.tumble.position.set(x, this.landAt(x, z) + HALF_HIGH_M + lift, z);
    this.tumble.rotation.set(0, turn + toRadians(HOUSE.turnDeg), -roll, 'YXZ');
    const { uTruckAt, uStands, uMess } = this.uniforms;
    uTruckAt.value.set(at[0], at[1], turn, 1 - 0.5 * rolled);
    uStands.value.set(
      1 - 0.75 * smoothstep(gustKmh, STANDS.from, STANDS.to),
      1 - smoothstep(gustKmh, PORCH.from, PORCH.to),
    );
    uMess.value = smoothstep(gustKmh, MESS.from, MESS.to);
  }
}
