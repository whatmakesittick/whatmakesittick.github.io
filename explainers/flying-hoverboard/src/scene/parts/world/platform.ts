import { Group } from 'three';
import type { BufferGeometry } from 'three';
import type { MaterialLibrary } from '@core/scene/materials';
import type { ResourceTracker } from '@core/scene/resources';
import type { SiteFinishes } from './finishes';
import { TREAD_TILE_M } from './paint/layouts';
import { meshOf, metreUvs, post, railRun, slab, steps, tinted } from './shapes';
import type { Triple } from './shapes';
import { withRimLight } from './rim';
import type { RimUniforms } from './rim';
import { worldMaterial } from './shading';
import { PLATFORM, WATER_EDGE } from './site';
import type { Span } from './site';

const PAINT = { steel: '#8d9399', pile: '#26292d', safety: '#d4a22c' } as const;
const POST_SIDES = 8;
const DECK = { spread: 0.06, glint: 0.45 } as const;
const TRIM_LIFT = 0.015;
const GUIDE = { band: 0.45, inset: 3, out: 0.38 } as const;
const WALK_RAIL_SPACING = 2.5;
const APPROACH = { size: 0.18, height: 0.02, inset: 0.12, spread: 3 } as const;
const WALK = { pileFrom: 2, pileScale: 0.7, stringer: 0.08, depth: 0.25 } as const;

const CENTRE_X = (PLATFORM.x[0] + PLATFORM.x[1]) / 2;
const UNDER = -PLATFORM.deck;
const BEAM_FOOT = UNDER - PLATFORM.stringers.depth;

function paint(parts: BufferGeometry[], hex: string): BufferGeometry[] {
  return parts.map((part) => tinted(part, hex));
}

function frame(): BufferGeometry[] {
  const { stringers, crossBeams, piles } = PLATFORM;
  const beams = [
    ...stringers.z.map((z) =>
      slab(PLATFORM.x, [BEAM_FOOT, UNDER], [z - stringers.width / 2, z + stringers.width / 2]),
    ),
    ...crossBeams.x.map((dx) =>
      slab(
        [CENTRE_X + dx - crossBeams.width / 2, CENTRE_X + dx + crossBeams.width / 2],
        [UNDER - crossBeams.depth, UNDER],
        PLATFORM.z,
      ),
    ),
  ];
  const stilts = piles.x.flatMap((dx) =>
    piles.z.map((z) => post(CENTRE_X + dx, z, [piles.bottom, BEAM_FOOT], piles.radius, POST_SIDES)),
  );
  return [...paint(beams, PAINT.steel), ...paint(stilts, PAINT.pile)];
}

function guides(): BufferGeometry[] {
  const { radius, top } = PLATFORM.guides;
  const z = PLATFORM.z[0] - GUIDE.out;
  return [-GUIDE.inset, GUIDE.inset].flatMap((dx) => [
    tinted(
      post(CENTRE_X + dx, z, [PLATFORM.piles.bottom, top - GUIDE.band], radius, POST_SIDES),
      PAINT.pile,
    ),
    tinted(post(CENTRE_X + dx, z, [top - GUIDE.band, top], radius, POST_SIDES), PAINT.safety),
  ]);
}

function trim(): BufferGeometry[] {
  const [x0, x1] = PLATFORM.x;
  const [z0, z1] = PLATFORM.z;
  const y: Span = [0, TRIM_LIFT];
  const width = PLATFORM.trim;
  return paint(
    [
      slab([x0, x1], y, [z0, z0 + width]),
      slab([x0, x1], y, [z1 - width, z1]),
      slab([x0, x0 + width], y, [z0, z1]),
      slab([x1 - width, x1], y, [z0, z1]),
    ],
    PAINT.safety,
  );
}

function rails(): BufferGeometry[] {
  const { inset } = PLATFORM.rail;
  const [x0, x1] = PLATFORM.x;
  const [z0, z1] = PLATFORM.z;
  const corner: Triple = [x1 - inset, 0, z0 + inset];
  const walk = PLATFORM.walkway;
  const walkRails = walk.x.flatMap((x) =>
    railRun([x, 0, walk.z[0] + inset], [x, 0, walk.z[1]], {
      ...PLATFORM.rail,
      spacing: WALK_RAIL_SPACING,
    }),
  );
  return paint(
    [
      ...railRun([x0 + inset, 0, z0 + inset], corner, PLATFORM.rail),
      ...railRun(corner, [x1 - inset, 0, z1 - inset], PLATFORM.rail),
      ...walkRails,
    ],
    PAINT.steel,
  );
}

function walkwayFrame(): BufferGeometry[] {
  const walk = PLATFORM.walkway;
  const spacing = (WATER_EDGE - walk.z[0]) / walk.piles;
  const piles = steps(walk.z[0] + WALK.pileFrom, WATER_EDGE, spacing).flatMap((z) =>
    walk.x.map((x) =>
      post(
        x,
        z,
        [PLATFORM.piles.bottom, UNDER],
        PLATFORM.piles.radius * WALK.pileScale,
        POST_SIDES,
      ),
    ),
  );
  const stringers = walk.x.map((x) =>
    slab([x - WALK.stringer, x + WALK.stringer], [UNDER - WALK.depth, UNDER], walk.z),
  );
  return [...paint(piles, PAINT.pile), ...paint(stringers, PAINT.steel)];
}

export function lampSpots(): (readonly [number, number])[] {
  const { inset } = PLATFORM.rail;
  return [
    [PLATFORM.x[1] - inset, PLATFORM.z[1] - inset],
    [PLATFORM.x[0] + inset, PLATFORM.z[0] + inset],
  ];
}

function lights(): BufferGeometry[] {
  const { height, head } = PLATFORM.lamps;
  const heads = lampSpots().map(([x, z]) => post(x, z, [height, height + head], head, POST_SIDES));
  const approach = steps(
    -APPROACH.spread,
    APPROACH.spread,
    (2 * APPROACH.spread) / (PLATFORM.approachLights - 1),
  ).map((z) =>
    slab(
      [
        PLATFORM.x[0] + APPROACH.inset - APPROACH.size / 2,
        PLATFORM.x[0] + APPROACH.inset + APPROACH.size / 2,
      ],
      [0, APPROACH.height],
      [z - APPROACH.size / 2, z + APPROACH.size / 2],
    ),
  );
  return [...heads, ...approach];
}

export function buildLandingPlatform(
  materials: MaterialLibrary,
  tracker: ResourceTracker,
  finishes: SiteFinishes,
  rim: RimUniforms,
): Group {
  const material = (finish: keyof SiteFinishes) =>
    worldMaterial(materials, 'landingPlatform', finishes[finish]);
  const walk = PLATFORM.walkway;
  const { height, radius } = PLATFORM.lamps;
  const lampPosts = paint(
    lampSpots().map(([x, z]) => post(x, z, [0, height], radius, POST_SIDES)),
    PAINT.steel,
  );
  const platform = new Group();
  platform.name = 'landing-platform';
  platform.add(
    meshOf(
      tracker,
      'deck',
      [slab(PLATFORM.x, [UNDER, 0], PLATFORM.z), slab(walk.x, [-walk.deck, 0], walk.z)].map(
        (part) => metreUvs(part, TREAD_TILE_M),
      ),
      withRimLight(material('steel'), rim, DECK.spread, DECK.glint),
    ),
    meshOf(
      tracker,
      'platform-frame',
      [...frame(), ...guides(), ...trim(), ...rails(), ...walkwayFrame(), ...lampPosts],
      material('painted'),
    ),
    meshOf(tracker, 'platform-lights', lights(), material('lamps')),
  );
  return platform;
}
