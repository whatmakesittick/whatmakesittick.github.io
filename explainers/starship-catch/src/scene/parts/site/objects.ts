import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Matrix4,
  Quaternion,
  RingGeometry,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { BufferGeometry, Group, MeshStandardMaterial } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import { SITE } from '../../../model/layout';
import { Batch, instancedOf, materialOf, meshOf, merged, namedGroup } from '../context';
import type { PartContext } from '../context';
import { Members, unitBox, unitTube } from '../tower/members';
import type { Vec } from '../tower/members';
import { weathered } from '../tower/weathering';
import type { Weather } from '../tower/weathering';
import { HALLS, PIPE_RACK, TANKS } from './plan';
import type { Hall, Tank } from './plan';

const SEGMENTS = 24;
const TANK = {
  sink: 0.5,
  head: 0.3,
  headSteps: 4,
  band: { pitch: 3.4, height: 0.32, proud: 0.07, from: 2.2, top: 0.6 },
  plinth: { out: 0.8, height: 0.9 },
  deck: { out: 1, fascia: 0.3, rail: 1.05, bar: 0.09 },
  pipe: { radius: 0.24, out: 0.6, segments: 6 },
} as const;
const SPHERE = {
  lift: 1.55,
  legs: 8,
  leg: 0.34,
  band: 0.55,
  brace: 0.1,
  braceTop: 0.62,
  pad: { out: 1.4, height: 0.6 },
} as const;
const RACK = {
  pipes: [
    [0.34, -0.85],
    [0.27, 0],
    [0.21, 0.8],
  ],
  every: 7.6,
  post: 0.32,
  beam: 2.6,
  branch: 0.22,
} as const;
const HALL = {
  sink: 0.5,
  roof: { rise: 0.7, inset: 0.4 },
  parapet: { height: 1.4, lift: 0.3 },
  plinth: 1.6,
  line: { width: 0.5, every: 11 },
  proud: { near: 0.16, share: 2e-4 },
  door: { height: 0.62, width: 0.45, tall: 40, tallHeight: 0.86, tallWidth: 0.42 },
} as const;
const TONE = {
  paint: '#ffffff',
  steel: '#949290',
  band: '#62615f',
  grey: '#d3d3d2',
  concrete: '#d8d3c9',
  rail: '#777674',
  wall: '#ffffff',
  roof: '#b5b5b5',
  line: '#c6c6c6',
  parapet: '#d0d0d0',
  base: '#dcd7cd',
  door: '#7a7a7a',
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

const FINISH = {
  tank: { color: '#e3e3df', vertexColors: true, roughness: 0.5, metalness: 0.18 },
  hall: { color: '#bfc3c6', vertexColors: true, roughness: 0.62, metalness: 0.12 },
  pole: { color: '#9a9ea3', roughness: 0.5, metalness: 0.6 },
  kerb: { color: '#b9b4a8', roughness: 0.9, metalness: 0 },
} as const satisfies Record<string, MaterialFinish>;
const TANK_WEATHER: Weather = {
  mottle: 0.16,
  streak: 0.5,
  under: 0.15,
  base: 0.35,
  scuff: 0,
  grain: 0.12,
};
const HALL_WEATHER: Weather = {
  mottle: 0.12,
  streak: 0.35,
  under: 0,
  base: 0.25,
  scuff: 0,
  grain: 0.1,
  ribs: 0.25,
};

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

function tinted(geometry: BufferGeometry, hex: string): BufferGeometry {
  const { r, g, b } = new Color(hex);
  const count = geometry.getAttribute('position').count;
  const colours = Array.from({ length: count }, () => [r, g, b]).flat();
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  return geometry;
}

function finished(context: PartContext, finish: MaterialFinish, weather: Weather) {
  const material: MeshStandardMaterial = materialOf(context, 'site', finish);
  material.envMap = context.environment;
  return weathered(material, weather);
}

function band(radius: number, bottom: number, top: number, closed = false): BufferGeometry {
  const geometry = new CylinderGeometry(radius, radius, top - bottom, SEGMENTS, 1, !closed);
  return geometry.translate(0, (top + bottom) / 2, 0);
}

function head(radius: number, base: number): BufferGeometry {
  const rise = radius * TANK.head;
  const points = Array.from({ length: TANK.headSteps + 1 }, (_, step) => {
    const angle = (step / TANK.headSteps) * (Math.PI / 2);
    return new Vector2(Math.max(radius * Math.cos(angle), 0.001), base + rise * Math.sin(angle));
  });
  return new LatheGeometry(points, SEGMENTS);
}

function deck(radius: number, y: number): BufferGeometry[] {
  const { out, fascia, rail, bar } = TANK.deck;
  const outer = radius + out;
  const floor = new RingGeometry(radius, outer, SEGMENTS, 1)
    .rotateX(-Math.PI / 2)
    .translate(0, y, 0);
  return [
    tinted(floor, TONE.rail),
    tinted(band(outer, y - fascia, y), TONE.rail),
    tinted(band(outer, y + rail - bar, y + rail), TONE.rail),
  ];
}

function upright([x, z, radius, height, , bare]: Tank): BufferGeometry {
  const { band: rings, plinth, pipe } = TANK;
  const top = height - radius * TANK.head;
  const shell = bare ? TONE.steel : TONE.paint;
  const parts = [
    tinted(band(radius, -TANK.sink, top), shell),
    tinted(head(radius, top), shell),
    tinted(band(radius + plinth.out, -TANK.sink, plinth.height, true), TONE.concrete),
    tinted(band(radius + rings.proud, top - rings.top, top), TONE.band),
    ...deck(radius, top),
  ];
  for (let y = rings.from; y < top - rings.pitch / 2; y += rings.pitch) {
    parts.push(tinted(band(radius + rings.proud, y, y + rings.height), TONE.band));
  }
  const toRack = Math.sign(PIPE_RACK.z - z);
  const riser = new CylinderGeometry(pipe.radius, pipe.radius, top, pipe.segments, 1, true);
  parts.push(tinted(riser.translate(0, top / 2, toRack * (radius + pipe.out)), TONE.grey));
  return placed(merged(parts), x, 0, z);
}

function sphere([x, z, radius]: Tank): BufferGeometry {
  const centre = radius * SPHERE.lift;
  const legs = new Members();
  const braces = new Members();
  const feet: Vec[] = Array.from({ length: SPHERE.legs }, (_, index) => {
    const angle = (index / SPHERE.legs) * Math.PI * 2;
    return [Math.cos(angle) * radius, 0, Math.sin(angle) * radius];
  });
  feet.forEach((foot, index) => {
    const [fx, , fz] = foot;
    const [nx, , nz] = feet[(index + 1) % feet.length];
    const brace = centre * SPHERE.braceTop;
    legs.bar([fx, -TANK.sink, fz], [fx, centre, fz], SPHERE.leg);
    braces.bar([fx, 0, fz], [nx, brace, nz], SPHERE.brace);
    braces.bar([nx, 0, nz], [fx, brace, fz], SPHERE.brace);
  });
  const { pad } = SPHERE;
  return placed(
    merged([
      tinted(
        new SphereGeometry(radius, SEGMENTS, SEGMENTS / 2).translate(0, centre, 0),
        TONE.paint,
      ),
      tinted(band(radius * 1.01, centre - SPHERE.band / 2, centre + SPHERE.band / 2), TONE.band),
      tinted(legs.merge(unitTube(8)), TONE.grey),
      tinted(braces.merge(unitBox()), TONE.band),
      tinted(band(radius + pad.out, -TANK.sink, pad.height, true), TONE.concrete),
    ]),
    x,
    0,
    z,
  );
}

function rack(): BufferGeometry {
  const { z, from, to, height } = PIPE_RACK;
  const pipes = new Members();
  const frames = new Members();
  RACK.pipes.forEach(([radius, dz]) =>
    pipes.bar([from, height + radius, z + dz], [to, height + radius, z + dz], 2 * radius),
  );
  for (let x = from + RACK.every / 2; x < to; x += RACK.every) {
    frames.bar([x, -TANK.sink, z], [x, height, z], RACK.post);
    frames.slab(
      [x - RACK.post / 2, height - RACK.post, z - RACK.beam / 2],
      [x + RACK.post / 2, height, z + RACK.beam / 2],
    );
  }
  TANKS.filter((tank) => !tank[4]).forEach(([tx, tz, radius]) => {
    const side = Math.sign(z - tz);
    const y = height + RACK.branch;
    pipes.bar([tx, y, tz + side * (radius + TANK.pipe.out)], [tx, y, z - side], 2 * RACK.branch);
  });
  return merged([
    tinted(pipes.merge(unitTube(8)), TONE.grey),
    tinted(frames.merge(unitBox()), TONE.rail),
  ]);
}

function tankFarm(context: PartContext): Group {
  const geometry = merged([
    ...TANKS.map((tank) => (tank[4] ? sphere(tank) : upright(tank))),
    rack(),
  ]);
  return namedGroup(
    'tankFarm',
    meshOf(context, geometry, finished(context, FINISH.tank, TANK_WEATHER)),
  );
}

function slabAt(a: Vec, b: Vec, hex: string): BufferGeometry {
  return tinted(new Members().slab(a, b).merge(unitBox()), hex);
}

function lines(hall: Hall, proud: number): BufferGeometry[] {
  const [x, z, width, depth, height] = hall;
  const { width: thick, every } = HALL.line;
  const bottom = HALL.plinth;
  const top = height - HALL.parapet.height;
  const pieces: BufferGeometry[] = [];
  const along = (length: number, place: (at: number) => [Vec, Vec]) => {
    const count = Math.max(1, Math.round(length / every));
    for (let step = 1; step < count; step += 1) {
      const [a, b] = place(-length / 2 + (step * length) / count);
      pieces.push(slabAt(a, b, TONE.line));
    }
  };
  [1, -1].forEach((side) => {
    const faceZ = z + side * (depth / 2 + proud / 2);
    along(width, (at) => [
      [x + at - thick / 2, bottom, faceZ - proud / 2],
      [x + at + thick / 2, top, faceZ + proud / 2],
    ]);
    const faceX = x + side * (width / 2 + proud / 2);
    along(depth, (at) => [
      [faceX - proud / 2, bottom, z + at - thick / 2],
      [faceX + proud / 2, top, z + at + thick / 2],
    ]);
  });
  return pieces;
}

function hall(building: Hall): BufferGeometry[] {
  const [x, z, width, depth, height] = building;
  const proud = Math.max(HALL.proud.near, Math.hypot(x, z) * HALL.proud.share);
  const { roof, parapet, door } = HALL;
  const halfX = width / 2;
  const halfZ = depth / 2;
  const tall = height > door.tall;
  const doorHeight = height * (tall ? door.tallHeight : door.height);
  const doorHalf = (depth * (tall ? door.tallWidth : door.width)) / 2;
  const rim = height + parapet.lift;
  return [
    slabAt([x - halfX, -HALL.sink, z - halfZ], [x + halfX, height, z + halfZ], TONE.wall),
    slabAt(
      [x - halfX - proud, height - parapet.height, z - halfZ - proud],
      [x + halfX + proud, rim, z + halfZ + proud],
      TONE.parapet,
    ),
    slabAt(
      [x - halfX + roof.inset, rim, z - halfZ + roof.inset],
      [x + halfX - roof.inset, rim + roof.rise, z + halfZ - roof.inset],
      TONE.roof,
    ),
    slabAt(
      [x - halfX - proud, -HALL.sink, z - halfZ - proud],
      [x + halfX + proud, HALL.plinth, z + halfZ + proud],
      TONE.base,
    ),
    slabAt(
      [x + halfX, HALL.plinth, z - doorHalf],
      [x + halfX + 2 * proud, doorHeight, z + doorHalf],
      TONE.door,
    ),
    ...lines(building, proud),
  ];
}

function halls(context: PartContext): Group {
  const geometry = merged(HALLS.flatMap(hall));
  return namedGroup(
    'halls',
    meshOf(context, geometry, finished(context, FINISH.hall, HALL_WEATHER)),
  );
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
  return {
    farm: tankFarm(context),
    halls: halls(context),
    details: namedGroup('details', poles(context), kerb(context)),
  };
}
