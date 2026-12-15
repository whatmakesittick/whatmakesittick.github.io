import { BufferAttribute, BufferGeometry, Group } from 'three';
import type { MaterialLibrary } from '@core/scene/materials';
import type { ResourceTracker } from '@core/scene/resources';
import { riverCentreZ } from '../../../model/layout';
import type { SiteFinishes } from './finishes';
import { ROWS, gridIndex } from './grid';
import { ROAD_TILE, STONE_TILE_M } from './paint/surfaces';
import { bar, meshOf, metreUvs, post, railRun, slab, steps, tinted } from './shapes';
import type { Triple } from './shapes';
import { worldMaterial } from './shading';
import { CENTRE, LAMPS, PAVING, ROAD, STAIR, TERRACE_Y } from './site';
import type { Span } from './site';

const PAINT = {
  plinth: '#a7a399',
  wall: '#cdc7ba',
  timber: '#8b6a4c',
  roof: '#3b3e43',
  frame: '#2b2e32',
  metal: '#2f3236',
} as const;
const PAVE_LIFT = 0.03;
const GLASS = { proud: 0.06, side: 1.5 } as const;
const COLUMNS = { radius: 0.12, inset: 1, count: 5 } as const;
const RAIL = { height: CENTRE.rail.height, mid: 0.5, radius: 0.03, spacing: 2 } as const;
const HANDRAIL = { height: 0.95, out: 0.12 } as const;
const LAMP_HEAD = { size: 0.22, drop: 0.12 } as const;
const CAR_PARK_U: Span = [0.14, 0.42];

const GROUND = TERRACE_Y;
const PAVE: Span = [GROUND, GROUND + PAVE_LIFT];

function widen([from, to]: Span, by: number): Span {
  return [from - by, to + by];
}

function roadStrip(): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  ROWS.forEach((x) => {
    const centre = riverCentreZ(x);
    ROAD.z.forEach((offset, column) => {
      positions.push(x, GROUND + ROAD.lift, centre + offset);
      uvs.push(column, x / ROAD_TILE.along);
    });
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setIndex(gridIndex(ROWS.length, ROAD.z.length));
  geometry.computeVertexNormals();
  return geometry;
}

function carPark(): BufferGeometry {
  const [area] = PAVING.slice(1);
  const geometry = slab(area.x, PAVE, area.z);
  const position = geometry.getAttribute('position');
  const uvs = new Float32Array(position.count * 2);
  for (let index = 0; index < position.count; index += 1) {
    const share = (position.getZ(index) - area.z[0]) / (area.z[1] - area.z[0]);
    uvs.set(
      [
        CAR_PARK_U[0] + share * (CAR_PARK_U[1] - CAR_PARK_U[0]),
        position.getX(index) / ROAD_TILE.along,
      ],
      index * 2,
    );
  }
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  return geometry;
}

function stair(): BufferGeometry[] {
  const { x, z, foot, base, steps: count, landing } = STAIR;
  const tread = (x[1] - x[0]) / count;
  const rise = (GROUND - foot) / count;
  const flight = Array.from({ length: count }, (_, step) =>
    slab([x[0] + step * tread, landing.x[1]], [base, foot + (step + 1) * rise], z),
  );
  const paths = [PAVING[0], PAVING[2]].map((area) => slab(area.x, PAVE, area.z));
  return [...flight, slab(landing.x, [base, GROUND + PAVE_LIFT], landing.z), ...paths].map((part) =>
    metreUvs(part, STONE_TILE_M),
  );
}

function building(): BufferGeometry[] {
  const { x, z, height, plinth, roof, wing } = CENTRE;
  const top = GROUND + height;
  const columnZ = z[0] - roof.overhang + COLUMNS.inset;
  const columns = steps(x[0], x[1], (x[1] - x[0]) / (COLUMNS.count - 1)).map((columnX) =>
    post(columnX, columnZ, [GROUND, top], COLUMNS.radius),
  );
  return [
    tinted(slab(widen(x, 0.2), [GROUND, GROUND + plinth], widen(z, 0.2)), PAINT.plinth),
    tinted(slab(x, [GROUND + plinth, top], z), PAINT.wall),
    tinted(
      slab(
        widen(x, roof.overhang),
        [top, top + roof.thickness],
        [z[0] - roof.overhang, z[1] + roof.overhang / 2],
      ),
      PAINT.roof,
    ),
    tinted(slab(wing.x, [GROUND, GROUND + wing.height], wing.z), PAINT.timber),
    tinted(
      slab(
        [wing.x[0], wing.x[1] + 0.4],
        [GROUND + wing.height, GROUND + wing.height + roof.thickness],
        [wing.z[0] - 0.6, wing.z[1] + 0.3],
      ),
      PAINT.roof,
    ),
    ...columns.map((column) => tinted(column, PAINT.frame)),
    ...mullions(),
  ];
}

function mullions(): BufferGeometry[] {
  const { x, z, glass } = CENTRE;
  const y: Span = [GROUND + glass.from, GROUND + glass.to];
  const face: Span = [z[0] - GLASS.proud * 2, z[0] - GLASS.proud];
  const half = glass.frame / 2;
  const bars = steps(x[0] + glass.frame, x[1] - glass.frame, glass.mullion).map((at) =>
    slab([at - half, at + half], y, face),
  );
  const rails = [y[0], y[1]].map((at) => slab(x, [at - half, at + half], face));
  return [...bars, ...rails].map((part) => tinted(part, PAINT.frame));
}

function glazing(): BufferGeometry[] {
  const { x, z, glass, wing } = CENTRE;
  const y: Span = [GROUND + glass.from, GROUND + glass.to];
  return [
    slab(x, y, [z[0] - GLASS.proud, z[0]]),
    slab([x[0] - GLASS.proud, x[0]], y, [z[0] + GLASS.side, z[1] - GLASS.side]),
    slab(
      widen(wing.x, -GLASS.side / 2),
      [GROUND + glass.from, GROUND + wing.height - glass.from],
      [wing.z[0] - GLASS.proud, wing.z[0]],
    ),
  ];
}

function lampPositions(): Triple[] {
  return steps(LAMPS.from, LAMPS.to, LAMPS.spacing).map((x) => [
    x,
    GROUND,
    riverCentreZ(x) + LAMPS.z,
  ]);
}

function lamps(): BufferGeometry[] {
  return lampPositions().flatMap(([x, y, z]) => {
    const top = y + LAMPS.height;
    return [
      post(x, z, [y, top], LAMPS.radius),
      bar([x, top, z], [x, top, z + LAMPS.arm], LAMPS.radius),
    ];
  });
}

function lampHeads(): BufferGeometry[] {
  const half = LAMP_HEAD.size / 2;
  return lampPositions().map(([x, y, z]) => {
    const top = y + LAMPS.height;
    const end = z + LAMPS.arm;
    return slab([x - half, x + half], [top - LAMP_HEAD.drop, top], [end - half, end + half]);
  });
}

function railings(): BufferGeometry[] {
  const { rail } = CENTRE;
  const gap = STAIR.landing.x;
  const runs: Span[] = [
    [rail.from, gap[0]],
    [gap[1], rail.to],
  ];
  const terrace = runs.flatMap(([from, to]) =>
    railRun([from, GROUND, rail.z], [to, GROUND, rail.z], RAIL),
  );
  const { x, z, foot } = STAIR;
  const edge = z[0] + HANDRAIL.out;
  const hand = bar(
    [x[0], foot + HANDRAIL.height, edge],
    [x[1], GROUND + HANDRAIL.height, edge],
    RAIL.radius,
  );
  return [...terrace, hand].map((part) => tinted(part, PAINT.metal));
}

export function buildVisitorSite(
  materials: MaterialLibrary,
  tracker: ResourceTracker,
  finishes: SiteFinishes,
): Group {
  const material = (finish: keyof SiteFinishes) =>
    worldMaterial(materials, 'gorge', finishes[finish]);
  const site = new Group();
  site.name = 'visitor-site';
  site.add(
    meshOf(tracker, 'road', [roadStrip(), carPark()], material('road')),
    meshOf(tracker, 'paving', stair(), material('stone')),
    meshOf(
      tracker,
      'visitor-centre',
      [...building(), ...lamps().map((part) => tinted(part, PAINT.metal)), ...railings()],
      material('painted'),
    ),
    meshOf(tracker, 'windows', [...glazing(), ...lampHeads()], material('glow')),
  );
  return site;
}
