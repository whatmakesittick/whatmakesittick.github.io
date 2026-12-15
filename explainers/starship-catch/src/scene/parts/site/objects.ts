import {
  BoxGeometry,
  Color,
  Float32BufferAttribute,
  CylinderGeometry,
  LatheGeometry,
  Matrix4,
  Quaternion,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { BufferGeometry, MeshStandardMaterialParameters, Group } from 'three';
import { SITE } from '../../../model/layout';
import { Batch, instancedOf, materialOf, merged, namedGroup } from '../context';
import type { PartContext } from '../context';
import { HALLS, TANKS } from './plan';

const TANK = {
  segments: 20,
  dome: 0.12,
  domeSteps: 5,
  sphereLift: 1.55,
  skirt: 0.55,
  sinkBelow: 0.5,
} as const;
const POLE = {
  height: 30,
  top: 0.22,
  foot: 0.34,
  segments: 8,
  head: [2.6, 1.1, 1.2],
  edge: SITE.padHalf + 6,
} as const;
const KERB = { width: 0.6, rise: 0.5, sink: 0.3, gap: 36 } as const;
const HALL = {
  sink: 0.5,
  roof: 0.8,
  inset: 1.5,
  door: { depth: 0.6, height: 0.62, width: 0.45 },
  tones: { wall: '#dcdedf', roof: '#8f959b', door: '#565c63' },
} as const;

const FINISH = {
  tank: { color: '#e6e4df', roughness: 0.32, metalness: 0.55 },
  hall: { color: '#ffffff', vertexColors: true, roughness: 0.7, metalness: 0.15 },
  pole: { color: '#9a9ea3', roughness: 0.5, metalness: 0.6 },
  kerb: { color: '#b9b4a8', roughness: 0.9, metalness: 0 },
} as const satisfies Record<string, MeshStandardMaterialParameters>;

const SPOTS: readonly (readonly [number, number])[] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
  [0, 1],
  [0, -1],
  [1, 0],
].map(([a, b]) => [a * POLE.edge, b * POLE.edge] as const);

function matrix(x: number, y: number, z: number, sx: number, sy: number, sz: number): Matrix4 {
  return new Matrix4().compose(new Vector3(x, y, z), new Quaternion(), new Vector3(sx, sy, sz));
}

function placed(geometry: BufferGeometry, x: number, y: number, z: number): BufferGeometry {
  return geometry.translate(x, y, z);
}

function tankShape(): LatheGeometry {
  const points = [new Vector2(0.001, -TANK.sinkBelow), new Vector2(1, -TANK.sinkBelow)];
  for (let step = 0; step <= TANK.domeSteps; step += 1) {
    const angle = (step / TANK.domeSteps) * (Math.PI / 2);
    points.push(
      new Vector2(Math.max(Math.cos(angle), 0.001), 1 - TANK.dome + TANK.dome * Math.sin(angle)),
    );
  }
  return new LatheGeometry(points, TANK.segments);
}

function sphereShape(): BufferGeometry {
  const skirt = new CylinderGeometry(
    TANK.skirt,
    TANK.skirt * 1.1,
    TANK.sphereLift,
    TANK.segments,
    1,
    true,
  );
  return merged([
    placed(new SphereGeometry(1, TANK.segments, TANK.segments / 2), 0, TANK.sphereLift, 0),
    placed(skirt, 0, TANK.sphereLift / 2 - TANK.sinkBelow / 2, 0),
  ]);
}

function tankFarm(context: PartContext, finish: MeshStandardMaterialParameters): Group {
  const material = materialOf(context, 'site', finish);
  const upright = TANKS.filter((tank) => !tank[4]);
  const spheres = TANKS.filter((tank) => tank[4]);
  const tanks = instancedOf(context, tankShape(), material, upright.length);
  upright.forEach(([x, z, radius, height], index) =>
    tanks.setMatrixAt(index, matrix(x, 0, z, radius, height, radius)),
  );
  const balls = instancedOf(context, sphereShape(), material, spheres.length);
  spheres.forEach(([x, z, radius], index) =>
    balls.setMatrixAt(index, matrix(x, 0, z, radius, radius, radius)),
  );
  return namedGroup('tankFarm', tanks, balls);
}

function tinted(geometry: BufferGeometry, hex: string): BufferGeometry {
  const { r, g, b } = new Color(hex);
  const count = geometry.getAttribute('position').count;
  const colours = Array.from({ length: count }, () => [r, g, b]).flat();
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  return geometry;
}

function hall([x, z, width, depth, height]: (typeof HALLS)[number]): BufferGeometry[] {
  const { sink, roof, inset, door, tones } = HALL;
  const doorHeight = height * door.height;
  return [
    tinted(
      placed(new BoxGeometry(width, height + sink, depth), x, (height - sink) / 2, z),
      tones.wall,
    ),
    tinted(
      placed(new BoxGeometry(width - 2 * inset, roof, depth - 2 * inset), x, height + roof / 2, z),
      tones.roof,
    ),
    tinted(
      placed(
        new BoxGeometry(door.depth, doorHeight, depth * door.width),
        x + width / 2 + door.depth / 2,
        doorHeight / 2,
        z,
      ),
      tones.door,
    ),
  ];
}

function halls(context: PartContext): Group {
  return new Batch(context)
    .add('site', FINISH.hall, merged(HALLS.flatMap(hall)))
    .flush(namedGroup('halls')) as Group;
}

function poles(context: PartContext): Group {
  const shaft = new CylinderGeometry(POLE.top, POLE.foot, POLE.height, POLE.segments);
  const head = new BoxGeometry(...POLE.head);
  const unit = merged([placed(shaft, 0, POLE.height / 2, 0), placed(head, 0, POLE.height, 0)]);
  const mesh = instancedOf(context, unit, materialOf(context, 'site', FINISH.pole), SPOTS.length);
  SPOTS.forEach(([x, z], index) => mesh.setMatrixAt(index, matrix(x, 0, z, 1, 1, 1)));
  return namedGroup('poles', mesh);
}

function kerb(context: PartContext): Group {
  const half = SITE.padHalf;
  const height = KERB.rise + KERB.sink;
  const y = (KERB.rise - KERB.sink) / 2;
  const run = (length: number, x: number, z: number, alongX: boolean) =>
    placed(
      new BoxGeometry(alongX ? length : KERB.width, height, alongX ? KERB.width : length),
      x,
      y,
      z,
    );
  const westPiece = half - KERB.gap;
  const pieces = [
    run(2 * half, 0, -half, true),
    run(2 * half, 0, half, true),
    run(2 * half, half, 0, false),
    run(westPiece, -half, -(KERB.gap + westPiece / 2), false),
    run(westPiece, -half, KERB.gap + westPiece / 2, false),
  ];
  return new Batch(context)
    .add('site', FINISH.kerb, merged(pieces))
    .flush(namedGroup('kerb')) as Group;
}

export interface SiteObjects {
  readonly farm: Group;
  readonly halls: Group;
  readonly details: Group;
}

export function siteObjects(context: PartContext): SiteObjects {
  const tank = { ...FINISH.tank, envMap: context.environment, envMapIntensity: 0.8 };
  return {
    farm: tankFarm(context, tank),
    halls: halls(context),
    details: namedGroup('details', poles(context), kerb(context)),
  };
}
