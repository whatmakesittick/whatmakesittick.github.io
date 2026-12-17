import { Group, InstancedMesh, Matrix4, Object3D } from 'three';
import type { BufferGeometry, Material, MeshStandardMaterial, Points } from 'three';
import type { Steps } from '@core/scene/pacing';
import type { PartContext } from '../context';
import { instancedOf } from './city';
import { deckMesh, PAD } from './deck';
import { STYLE } from './districts';
import { VDX_SITE } from './geography';
import type { Plan2 } from './geography';
import { merge, post, slab, stairFlight } from './kit';
import type { Point3 } from './kit';
import { cart, charger, finish, glowPoints, litGlass, rounded, windsock } from './props';
import { shapeGeometry } from './shapes';

const PARAPET = { height: 1.05, thickness: 0.3 } as const;
const RING_LIGHTS = 28;
const EDGE_LIGHT_STEP_M = 4.5;
const LIGHT = { radius: 0.13, height: 0.05 } as const;
const ANNEX_ROOF_M = 16;

export interface Site {
  readonly group: Group;
  readonly deck: Object3D;
  readonly glows: Points[];
  readonly glass: MeshStandardMaterial;
}

function parapet(min: Plan2, max: Plan2, base: number): BufferGeometry[] {
  const [x0, z0] = min;
  const [x1, z1] = max;
  const t = PARAPET.thickness;
  const top = base + PARAPET.height;
  return [
    slab([x0, base - 0.4, z0], [x1, top, z0 + t]),
    slab([x0, base - 0.4, z1 - t], [x1, top, z1]),
    slab([x0, base - 0.4, z0 + t], [x0 + t, top, z1 - t]),
    slab([x1 - t, base - 0.4, z0 + t], [x1, top, z0 + 8]),
    slab([x1 - t, base - 0.4, z0 + 9.6], [x1, top, z1 - t]),
  ];
}

export function padLights(min: Plan2, max: Plan2, pads: readonly Plan2[], y: number): Point3[] {
  const lights: Point3[] = [];
  pads.forEach(([px, pz]) => {
    for (let i = 0; i < RING_LIGHTS; i += 1) {
      const a = (i / RING_LIGHTS) * Math.PI * 2;
      lights.push([px + Math.cos(a) * PAD.tlof, y, pz + Math.sin(a) * PAD.tlof]);
    }
  });
  for (let x = min[0] + 1; x <= max[0] - 1; x += EDGE_LIGHT_STEP_M)
    lights.push([x, y, min[1] + 0.9], [x, y, max[1] - 0.9]);
  for (let z = min[1] + 1 + EDGE_LIGHT_STEP_M; z < max[1] - 1; z += EDGE_LIGHT_STEP_M)
    lights.push([min[0] + 0.9, y, z], [max[0] - 0.9, y, z]);
  return lights;
}

export function lightStuds(context: PartContext, lights: readonly Point3[]): InstancedMesh {
  const geometry = context.tracker.track(post([0, 0, 0], LIGHT.height, LIGHT.radius));
  const mesh = new InstancedMesh(geometry, finish(context, 'light'), lights.length);
  const matrix = new Matrix4();
  lights.forEach(([x, y, z], i) => mesh.setMatrixAt(i, matrix.makeTranslation(x, y, z)));
  mesh.computeBoundingSphere();
  mesh.name = 'padLights';
  return mesh;
}

function cabin(context: PartContext, [x, y, z]: Point3, glassy: MeshStandardMaterial): Group {
  const group = new Group();
  const glass = slab([x - 4.53, y + 0.9, z - 2.53], [x + 4.53, y + 2.5, z + 2.53]);
  const left = windsock([x - 3.5, y + 3.3, z - 1.5], 0.6);
  const right = windsock([x + 14, y, z + 4], 0.6);
  group.add(
    merge(context, [rounded([9, 3.3, 5], 0.5, [x, y, z])], finish(context, 'white'), 'cabin'),
    merge(context, [glass], glassy, 'cabinGlass'),
    merge(
      context,
      [
        left.pole,
        right.pole,
        post([x + 3.2, y + 3.3, z + 1.2], 2.6, 0.04),
        slab([x + 2.6, y + 5.6, z + 1.1], [x + 3.8, y + 5.68, z + 1.3]),
      ],
      finish(context, 'parapet'),
      'masts',
    ),
    merge(context, [left.sock, right.sock], finish(context, 'orange'), 'socks'),
  );
  return group;
}

function stairs(context: PartContext, x: number, z: number, top: number): Mesh3 {
  const flight = stairFlight(top - ANNEX_ROOF_M, 1.4)
    .rotateY(Math.PI)
    .translate(x + (top - ANNEX_ROOF_M) * 1.55, ANNEX_ROOF_M, z);
  const rails = [0.75, -0.75].map((side) =>
    post([x + 1, ANNEX_ROOF_M, z + side], top - ANNEX_ROOF_M + 1, 0.03),
  );
  return merge(context, [flight, ...rails], finish(context, 'parapet'), 'stairs');
}

type Mesh3 = ReturnType<typeof merge>;

function fireCart(context: PartContext, [x, y, z]: Point3): Mesh3 {
  return merge(
    context,
    [
      slab([x - 0.6, y, z - 0.4], [x + 0.6, y + 1.0, z + 0.4]),
      post([x - 0.3, y + 1, z], 0.5, 0.17),
      post([x + 0.3, y + 1, z], 0.5, 0.17),
    ],
    finish(context, 'red'),
    'fireCart',
  );
}

export function* buildVdx(context: PartContext, city: Material): Steps<Site> {
  const group = new Group();
  group.name = 'vdx';
  const { min, max, pads, deck: top } = VDX_SITE;
  const body = {
    x: (min[0] + max[0]) / 2,
    z: (min[1] + max[1]) / 2,
    w: max[0] - min[0],
    d: max[1] - min[1],
    yaw: 0,
    lit: 0.5,
  };
  const annex = {
    x: max[0] + 7,
    z: min[1] + 12,
    w: 14,
    d: 24,
    h: ANNEX_ROOF_M,
    yaw: 0,
    style: STYLE.park,
    color: '#d9d5cc',
    lit: 0.6,
  };
  const park = {
    x: -70,
    z: 6,
    w: 56,
    d: 70,
    h: 17,
    yaw: 0,
    style: STYLE.park,
    color: '#d2cdc3',
    lit: 0.7,
  };
  group.add(
    yield* instancedOf(context, shapeGeometry('block'), city, [
      { ...body, h: top - 0.1, style: STYLE.fins, color: '#e7e3da' },
      annex,
      park,
    ]),
  );
  yield;
  const deck = deckMesh(context, VDX_SITE, top);
  const lights = padLights(min, max, pads, top + LIGHT.height);
  group.add(
    deck,
    lightStuds(context, lights),
    merge(context, parapet(min, max, top), finish(context, 'parapet'), 'parapet'),
  );
  yield;
  const glass = litGlass(context);
  group.add(cabin(context, [10, top, -26], glass), stairs(context, max[0], min[1] + 8.8, top));
  group.add(
    charger(context, [1.5, top, -13], [0.6, top + 0.05, -2.5]),
    cart(context, [8.5, top, -15], 0.5),
    fireCart(context, [-6, top, -14]),
  );
  const glows = [glowPoints(context, lights, '#5dff9a', 1.1)];
  group.add(...glows);
  const anchor = new Object3D();
  anchor.position.set(0, top, 0);
  group.add(anchor);
  group.position.x = VDX_SITE.x;
  return { group, deck: anchor, glows, glass };
}
