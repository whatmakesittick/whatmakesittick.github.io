import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Group, Mesh, Vector3 } from 'three';
import { FULL_TURN, lerp } from '@core/math';
import { METRE } from '../constants';
import { LAVA_FRAGMENT, LAVA_VERTEX } from '../shaders/lavaShader';
import { shaded, unpicked } from './context';
import type { EffectContext, GroundAt } from './context';

export interface FlowStop {
  readonly at: readonly [east: number, south: number];
  readonly wideM: number;
}

export type LavaPlan =
  | { readonly kind: 'river'; readonly stops: readonly FlowStop[]; readonly fadeM: number }
  | {
      readonly kind: 'pool';
      readonly at: readonly [east: number, south: number];
      readonly radiusM: number;
      readonly fadeM: number;
    };

export interface LavaState {
  readonly cooling: number;
  readonly reachM: number;
}

export interface Lava {
  readonly root: Group;
  set(state: LavaState): void;
}

const STEP_M = 14;
const RIBS = 12;
const LIFT_M = 1.6;
const POOL = { rings: 14, sides: 56 } as const;
const SPEED_MS = 7;
const NEARER = 4;
const CROWN = 1.2;
const POOL_SPEED = 0.8;

interface Sheet {
  readonly places: number[];
  readonly flows: number[];
  readonly faces: number[];
}

function put({ places, flows }: Sheet, east: number, up: number, south: number, flow: number[]) {
  places.push(east * METRE, up * METRE, south * METRE);
  flows.push(...flow);
}

function weave({ faces }: Sheet, rows: number, columns: number): void {
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const at = row * (columns + 1) + column;
      const below = at + columns + 1;
      faces.push(at, at + 1, below, below, at + 1, below + 1);
    }
  }
}

function river(stops: readonly FlowStop[], groundAt: GroundAt): Sheet {
  const sheet: Sheet = { places: [], flows: [], faces: [] };
  const path = new CatmullRomCurve3(
    stops.map(({ at: [east, south], wideM }) => new Vector3(east, wideM, south)),
    false,
    'centripetal',
  );
  const long = path.getLength();
  const rows = Math.ceil(long / STEP_M);
  for (let row = 0; row <= rows; row += 1) {
    const { x, y: wide, z } = path.getPointAt(row / rows);
    const way = path
      .getTangentAt(row / rows)
      .setY(0)
      .normalize();
    for (let rib = 0; rib <= RIBS; rib += 1) {
      const across = (rib / RIBS) * 2 - 1;
      const aside = (across * wide) / 2;
      const [east, south] = [x - way.z * aside, z + way.x * aside];
      const lift = LIFT_M * (CROWN - across ** 4);
      put(sheet, east, groundAt(east, south) + lift, south, [
        (row / rows) * long,
        aside,
        across,
        1,
      ]);
    }
  }
  weave(sheet, rows, RIBS);
  return sheet;
}

function pool([x, z]: readonly [number, number], radius: number, groundAt: GroundAt): Sheet {
  const sheet: Sheet = { places: [], flows: [], faces: [] };
  for (let ring = 0; ring <= POOL.rings; ring += 1) {
    const far = lerp(1, radius, ring / POOL.rings);
    for (let side = 0; side <= POOL.sides; side += 1) {
      const turn = (side / POOL.sides) * FULL_TURN;
      const [east, south] = [x + Math.cos(turn) * far, z + Math.sin(turn) * far];
      put(sheet, east, groundAt(east, south) + LIFT_M, south, [
        far,
        (turn * radius) / 2,
        (ring / POOL.rings) ** 3,
        POOL_SPEED,
      ]);
    }
  }
  weave(sheet, POOL.rings, POOL.sides);
  return sheet;
}

function woven({ places, flows, faces }: Sheet): BufferGeometry {
  const geometry = new BufferGeometry()
    .setAttribute('position', new BufferAttribute(new Float32Array(places), 3))
    .setAttribute('flow', new BufferAttribute(new Float32Array(flows), 4));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

export function buildLava(
  context: EffectContext,
  group: string,
  plans: readonly LavaPlan[],
  groundAt: GroundAt,
): Lava {
  const root = new Group();
  const uCooling = { value: 0 };
  const uReach = { value: 0 };
  plans.forEach((plan, order) => {
    const sheet =
      plan.kind === 'river' ? river(plan.stops, groundAt) : pool(plan.at, plan.radiusM, groundAt);
    const material = shaded(
      context,
      group,
      { uCooling, uReach, uFade: { value: plan.fadeM }, uSpeed: { value: SPEED_MS } },
      {
        vertexShader: LAVA_VERTEX,
        fragmentShader: LAVA_FRAGMENT,
        alphaToCoverage: !context.software,
        polygonOffset: true,
        polygonOffsetFactor: -NEARER - order,
        polygonOffsetUnits: -NEARER * (order + 1),
      },
    );
    root.add(unpicked(new Mesh(context.tracker.track(woven(sheet)), material)));
  });
  return {
    root,
    set({ cooling, reachM }) {
      root.visible = reachM > 0;
      uCooling.value = cooling;
      uReach.value = reachM;
    },
  };
}
