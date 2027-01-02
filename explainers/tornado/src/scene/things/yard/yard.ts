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
import { HOUSE, QUIET_GUST_KMH, WIND_IN_HOUSE } from '../../../model';
import { Passage } from '../follower';
import { pickup } from '../roadside/pickup';
import { solidMesh } from '../solid';
import type { ThingContext } from '../thing';
import { placeInYard } from './places';
import { YARD_FRAGMENT, YARD_VERTEX } from './yardShader';

const PATCH = { sizeM: 120, cells: 60, over: [18, 0] } as const;
const PICKUP = { at: [-5.7, 9], turnDeg: 12, color: '#435a70' } as const;
const SLIDES = { from: 205, to: 238, farM: 4.5, turnDeg: 62 } as const;
const ROLLS = { at: 252, farM: 10, turns: 3, seconds: 1.5 } as const;
const FLIES = { at: 300, farM: 70, seconds: 1.2 } as const;
const HALF_HIGH_M = 0.95;
const HALF_WIDE_M = 0.99;
const CRUSHED = 0.68;
const STANDS = { from: 200, to: 215 } as const;
const PORCH = { from: 150, to: 158 } as const;
const MESS = { from: 120, to: 250 } as const;
const SCOUR = { from: 232, to: 325 } as const;

export class Yard {
  readonly root = new Group();
  private readonly patch: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly car: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly tumble = new Group();
  private readonly uniforms = {
    uTruckAt: { value: new Vector4(0, 0, 0, 1) },
    uStands: { value: new Vector2(1, 1) },
    uMess: { value: 0 },
    uScour: { value: 0 },
    uBlows: { value: new Vector2(...WIND_IN_HOUSE) },
  };
  private readonly rolls = new Passage(ROLLS.seconds);
  private readonly flies = new Passage(FLIES.seconds);
  private gustKmh = QUIET_GUST_KMH;
  private readonly landAt: ThingContext['landAt'];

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
  }

  dispose(): void {
    [this.patch, this.car].forEach(({ geometry, material }) => {
      geometry.dispose();
      material.dispose();
    });
  }

  blow(gustKmh: number, jumps: boolean): void {
    this.gustKmh = gustKmh;
    this.rolls.go(gustKmh >= ROLLS.at, jumps);
    this.flies.go(gustKmh >= FLIES.at, jumps);
    const { uStands, uMess, uScour } = this.uniforms;
    uStands.value.set(
      1 - 0.75 * smoothstep(gustKmh, STANDS.from, STANDS.to),
      1 - smoothstep(gustKmh, PORCH.from, PORCH.to),
    );
    uMess.value = smoothstep(gustKmh, MESS.from, MESS.to);
    uScour.value = smoothstep(gustKmh, SCOUR.from, SCOUR.to);
    this.park();
  }

  update(seconds: number): boolean {
    const moving = [this.rolls, this.flies].filter((passage) => passage.update(seconds));
    if (moving.length > 0) this.park();
    return moving.length > 0;
  }

  private park(): void {
    const slid = smoothstep(this.gustKmh, SLIDES.from, SLIDES.to);
    const rolled = smoothstep(this.rolls.share);
    const flown = this.flies.share ** 2;
    const far = SLIDES.farM * slid + ROLLS.farM * rolled + FLIES.farM * flown;
    const at = [
      PICKUP.at[0] + WIND_IN_HOUSE[0] * far,
      PICKUP.at[1] + WIND_IN_HOUSE[1] * far,
    ] as const;
    const turn = toRadians(PICKUP.turnDeg + SLIDES.turnDeg * slid);
    const [x, z] = placeInYard(at);
    const roll = (rolled * ROLLS.turns + 2 * flown) * Math.PI;
    const lift = lerp(0, 1.2, 4 * rolled * (1 - rolled)) + 9 * flown * (1 - flown);
    this.tumble.position.set(x, this.landAt(x, z) + restsM(roll) + lift, z);
    this.tumble.rotation.set(0, turn + toRadians(HOUSE.turnDeg), -roll, 'YXZ');
    this.uniforms.uTruckAt.value.set(at[0], at[1], turn, 1 - 0.5 * rolled);
  }
}

function restsM(roll: number): number {
  const upright = Math.cos(roll);
  const high = upright < 0 ? HALF_HIGH_M * CRUSHED : HALF_HIGH_M;
  return high * Math.abs(upright) + HALF_WIDE_M * Math.abs(Math.sin(roll));
}
