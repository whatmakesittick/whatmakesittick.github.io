import { CylinderGeometry, Group, LatheGeometry, TorusGeometry, Vector2 } from 'three';
import type { BufferGeometry, IUniform, Mesh, ShaderMaterial } from 'three';
import { FULL_TURN, toRadians } from '@core/math';
import { TRUCK_AT } from '../../../model';
import { besideRoad, roadSlope } from '../../geometry/road';
import type { AssemblyState } from '../../../ids';
import { Solid, solidMesh } from '../solid';
import type { Coat } from '../solid';
import { isNearGround } from '../thing';
import type { Thing, ThingContext } from '../thing';
import { shadowUnder } from './shadow';
import { wheel } from './wheels';

const WHITE: Coat = { color: '#e6e6e2', gloss: 0.35 };
const CAB: Coat = { color: '#e9e9e6', gloss: 0.7 };
const STRIPE: Coat = { color: '#23467a', gloss: 0.6 };
const GLASS: Coat = { color: '#0c1013', gloss: 1 };
const DARK: Coat = { color: '#232426', gloss: 0.12 };
const STEEL: Coat = { color: '#8d8f90', gloss: 0.4 };
const RED: Coat = { color: '#b3261f', gloss: 0.5 };
const CHROME: Coat = { color: '#b9bbbb', gloss: 0.8 };
const LAMP: Coat = { color: '#ff8a14', glow: 1 };

const DISH = { radius: 1.22, deep: 0.36, rim: 0.17, at: [0, 3.72, -2.75] as const } as const;
const SCAN = { turnPerS: 0.42, upDeg: 4 } as const;
const PARKED_M = 5.5;
const SHADOW = { size: [2.3, 9.2], ahead: 0.3 } as const;
const BEACON = { everyS: 1.6, least: 0.5, most: 7 } as const;
const SIDES = [-1, 1] as const;

function truck(): BufferGeometry {
  const solid = new Solid();
  const taper = (y: number) => (y > 1.75 ? 1 - (y - 1.75) * 0.1 : 1);
  solid.slab(
    [
      [1.35, 0.72],
      [1.35, 2.62],
      [2.95, 2.62],
      [3.45, 1.78],
      [4.75, 1.58],
      [4.9, 1.4],
      [4.9, 0.72],
    ],
    2.1,
    CAB,
    taper,
  );
  solid.box([1.7, 0.72, 0.03], [0, 2.17, 3.22], GLASS, [-0.54, 0, 0]);
  SIDES.forEach((side) => {
    solid.box([0.03, 0.62, 0.75], [side * 1.03, 2.16, 2.55], GLASS);
    solid.box([0.03, 0.62, 0.6], [side * 1.03, 2.16, 1.75], GLASS);
    solid.box([0.02, 0.2, 3.3], [side * 1.06, 1.45, 3.1], STRIPE);
    solid.box([0.3, 0.16, 0.06], [side * 0.8, 1.1, 4.92], CHROME);
    solid.box([0.1, 0.5, 0.2], [side * 1.32, 2.2, 3.15], DARK);
    solid.box([0.55, 0.22, 1.25], [side * 1.02, 1.02, 3.95], DARK);
    wheel(solid, [side * 1.02, 3.95], 0.52, 0.3);
    wheel(solid, [side * 0.98, -2.5], 0.52, 0.56);
    [-4.35, 0.95].forEach((z) => {
      const foot = side < 0 ? 0.02 : -0.16;
      solid.box([0.14, 1.1 - foot, 0.14], [side * 1.24, (1.1 + foot) / 2, z], STEEL);
      solid.box([0.4, 0.07, 0.4], [side * 1.24, foot, z], STEEL);
    });
    for (let part = 0; part < 14; part += 1)
      solid.box([0.03, 0.11, 0.38], [side * 1.235, 1.14, 0.9 - part * 0.4], part % 2 ? WHITE : RED);
    solid.box([0.7, 0.45, 1.3], [side * 0.85, 0.82, -0.6], DARK);
  });
  solid.box([1.5, 0.5, 0.05], [0, 1.08, 4.93], DARK);
  solid.box([2.2, 0.24, 0.2], [0, 0.72, 4.98], CHROME);
  solid.box([2.44, 0.16, 6], [0, 1.16, -1.75], DARK);
  solid.box([0.8, 0.3, 8], [0, 0.85, -0.5], DARK);
  solid.box([2.25, 1.75, 2], [0, 2.12, 0.15], WHITE);
  solid.box([2.3, 0.05, 2.05], [0, 3.01, 0.15], STEEL);
  solid.box([0.03, 0.55, 0.7], [1.13, 2.35, 0.3], GLASS);
  solid.box([0.03, 1.5, 0.66], [-1.13, 2.05, -0.3], STEEL);
  solid.box([0.9, 0.35, 0.9], [0.4, 3.2, 0.3], WHITE);
  solid.box([1.05, 1.15, 0.85], [-0.55, 1.82, -1.5], WHITE);
  solid.box([0.02, 0.5, 0.5], [-1.085, 1.9, -1.5], DARK);
  solid.tube([0.62, 0.5], 0.5, [0, 1.5, -2.75], WHITE, { sides: 18 });
  solid.tube([0.42, 0.42], 1.5, [0, 2.4, -2.75], WHITE, { sides: 18 });
  solid.tube([0.02, 0.01], 2.4, [0.95, 4.1, 0.9], DARK, { sides: 5 });
  solid.box([0.34, 0.14, 0.2], [0, 2.7, 2.2], DARK);
  return solid.build();
}

function dish(): BufferGeometry {
  const solid = new Solid();
  const { radius, deep, rim } = DISH;
  const bowl = Array.from({ length: 9 }, (_, n) => {
    const out = (n / 8) * (radius - rim);
    return new Vector2(Math.max(out, 0.001), deep * (out / radius) ** 2);
  });
  const facing = [Math.PI / 2, 0, 0] as const;
  solid.add(new LatheGeometry(bowl, 36), WHITE, [0, 0, 0], facing);
  const back = bowl.map(({ x, y }) => new Vector2(x, y - 0.05)).reverse();
  solid.add(new LatheGeometry(back, 36), WHITE, [0, 0, 0], facing);
  const lip = deep * ((radius - rim) / radius) ** 2;
  solid.add(
    new LatheGeometry(
      [
        new Vector2(radius - rim, lip - 0.05),
        new Vector2(radius, lip + 0.04),
        new Vector2(radius, lip + 0.09),
        new Vector2(radius - rim, lip),
      ],
      36,
    ),
    WHITE,
    [0, 0, 0],
    facing,
  );
  const holes = 36;
  for (let hole = 0; hole < holes; hole += 1) {
    const turn = (hole / holes) * FULL_TURN;
    const out = radius - rim * 0.45;
    solid.add(
      new CylinderGeometry(hole % 2 ? 0.045 : 0.03, hole % 2 ? 0.045 : 0.03, 0.2, 6),
      DARK,
      [Math.cos(turn) * out, Math.sin(turn) * out, lip + 0.02],
      facing,
    );
  }
  solid.add(new TorusGeometry(0.46, 0.05, 6, 24), WHITE, [0, 0, -0.16]);
  solid.tube([0.44, 0.44], 0.26, [0, 0, -0.18], WHITE, { turn: facing, sides: 20 });
  solid.tube([0.2, 0.2], 1.1, [0, 0, -0.5], WHITE, { turn: [0, 0, Math.PI / 2] });
  [0.4, 2.5, 4.6].forEach((turn) => {
    const [x, y] = [Math.cos(turn) * 0.85, Math.sin(turn) * 0.85];
    solid.add(
      new CylinderGeometry(0.018, 0.018, 1.25, 5).rotateX(Math.PI / 2),
      DARK,
      [x / 2, y / 2, 0.62],
      [Math.atan2(y, 1.1), -Math.atan2(x, 1.1), 0],
    );
  });
  solid.tube([0.07, 0.05], 0.2, [0, 0, 1.15], DARK, { turn: facing });
  solid.box([0.5, 0.5, 0.35], [0, 0, -0.85], STEEL);
  return solid.build();
}

export class RadarTruck implements Thing {
  readonly root = new Group();
  private readonly meshes: readonly Mesh<BufferGeometry, ShaderMaterial>[];
  private readonly mount = new Group();
  private readonly glow: IUniform<number> = { value: BEACON.least };
  private readonly stillness: boolean;
  private seconds = 0;

  constructor({ shared, landAt, stillness }: ThingContext) {
    this.stillness = stillness;
    this.root.name = 'radarTruck';
    const [x, z] = besideRoad(TRUCK_AT[1], PARKED_M);
    this.root.position.set(x, landAt(x, z), z);
    this.root.rotation.y = Math.PI + Math.atan(roadSlope(z));
    const body = solidMesh(truck(), shared);
    const bowl = solidMesh(dish(), shared);
    const lamp = solidMesh(
      new Solid().tube([0.09, 0.07], 0.16, [0, 3.48, 0.3], LAMP).build(),
      shared,
      { uGlow: this.glow },
    );
    bowl.rotation.x = -toRadians(SCAN.upDeg);
    this.mount.position.set(...DISH.at);
    const yoke = solidMesh(
      SIDES.reduce(
        (solid, side) => solid.box([0.14, 0.95, 0.36], [side * 0.56, -0.28, -0.35], WHITE),
        new Solid().box([1.26, 0.16, 0.5], [0, -0.7, -0.3], WHITE),
      ).build(),
      shared,
    );
    this.mount.add(bowl, yoke);
    const shadow = shadowUnder(this.root, SHADOW.size, SHADOW.ahead, landAt);
    this.meshes = [body, bowl, yoke, lamp, shadow];
    this.root.add(shadow, body, lamp, this.mount);
    this.turn();
  }

  take(state: AssemblyState): void {
    this.root.visible = isNearGround(state);
  }

  update(_stormSeconds: number, tornadoSeconds: number): boolean {
    if (tornadoSeconds <= 0 || !this.root.visible) return false;
    this.seconds += tornadoSeconds;
    this.turn();
    return true;
  }

  dispose(): void {
    this.meshes.forEach(({ geometry, material }) => {
      geometry.dispose();
      material.dispose();
    });
  }

  private turn(): void {
    this.mount.rotation.y = this.seconds * SCAN.turnPerS;
    const beat = Math.sin((this.seconds / BEACON.everyS) * FULL_TURN);
    const share: number = this.stillness ? 0.5 : Math.max(beat, 0) ** 2;
    this.glow.value = BEACON.least + (BEACON.most - BEACON.least) * share;
  }
}
