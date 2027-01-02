import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, ShaderMaterial } from 'three';

import type { BeamReading, LandAt, Plan, Point } from '../../../ids';
import { HEAD, RADAR_BEARING_DEG, beamAt, towardsBearing } from '../../../model';
import { beamHeightText } from '../../../ui/format';
import { LAYERS } from '../../constants';
import { PixelLines } from '../air/lines';
import type { Line } from '../air/lines';
import { GLOWING } from '../air/strips';
import { Written } from '../written';
import { BEAM_FRAGMENT, BEAM_VERTEX } from './radarShader';

const SHAPE = { steps: 26, across: 10, halfM: 9000, leastKm: 20 } as const;
const WALL = 2;
const SIDES = [-1, 1] as const;
const NEAR_SIDE = 1;
const POSTS = { everyKm: 10, leastM: 120 } as const;
const MOST_LINES = 170;
const METRES_PER_KM = 1000;
const TICK_M = 420;
const HEIGHT_STYLE = { paddingTop: '9px' } as const;
const LOOKS = {
  edge: { px: 1.5, share: 0.8 },
  end: { px: 1.3, share: 0.6 },
  post: { px: 1.3, share: 0.65 },
  foot: { px: 1.2, share: 0.5, dashes: 2.5 },
  pole: { px: 3, share: 1 },
} as const;

type Level = 'bottomM' | 'topM' | 'centreM';
type Corner = readonly [share: number, side: number, level: Level];

interface Aimed {
  at(share: number, side: number): Plan;
  point(...corner: Corner): Point;
  landed(share: number, side: number): Point;
}

function heightsOn(km: number): Record<Level, number> {
  const { bottomM, topM, centreM } = beamAt(Math.max(km, SHAPE.leastKm));
  const share = Math.min(1, km / SHAPE.leastKm);
  return { bottomM: bottomM * share, topM: topM * share, centreM: centreM * share };
}

function sheetCorners(level: Level): readonly Corner[][] {
  return Array.from({ length: SHAPE.across + 1 }, (_, n) => {
    const side = (2 * n) / SHAPE.across - 1;
    return Array.from({ length: SHAPE.steps + 1 }, (__, step) => [step / SHAPE.steps, side, level]);
  });
}

function wallCorners(side: number): readonly Corner[][] {
  return (['bottomM', 'topM'] as const).map((level) =>
    Array.from({ length: SHAPE.steps + 1 }, (_, step) => [step / SHAPE.steps, side, level]),
  );
}

const SURFACES = [
  { rows: sheetCorners('bottomM'), wall: 0 },
  { rows: sheetCorners('topM'), wall: 0 },
  ...SIDES.map((side) => ({ rows: wallCorners(side), wall: WALL })),
] as const;
const CORNERS = SURFACES.flatMap(({ rows }) => rows.flat());

function beamGeometry(): BufferGeometry {
  const spots: number[] = [];
  const faces: number[] = [];
  SURFACES.forEach(({ rows, wall }) =>
    rows.forEach((row, index) =>
      row.forEach(([share, side], step) => {
        const at = spots.length / 2;
        const next = at + row.length;
        spots.push(share, wall || side);
        if (index < rows.length - 1 && step < row.length - 1)
          faces.push(at, at + 1, next, next, at + 1, next + 1);
      }),
    ),
  );
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(new Float32Array(CORNERS.length * 3), 3))
    .setAttribute('aAt', new BufferAttribute(new Float32Array(spots), 2))
    .setIndex(faces);
}

function aimedFrom(distanceKm: number, landAt: LandAt): Aimed {
  const [east, south] = towardsBearing(RADAR_BEARING_DEG);
  const far = distanceKm * METRES_PER_KM;
  const [x, z] = [HEAD[0] - east * far, HEAD[1] - south * far];
  const ground = landAt(x, z);
  const open = Math.atan2(SHAPE.halfM, far);
  const at = (share: number, side: number): Plan => {
    const [cos, sin] = [Math.cos(open * side) * far, Math.sin(open * side) * far];
    return [x + share * (east * cos - south * sin), z + share * (south * cos + east * sin)];
  };
  return {
    at,
    point(share, side, level) {
      const [along, across] = at(share, side);
      return [along, heightsOn(share * distanceKm)[level] + ground * (1 - share), across];
    },
    landed(share, side) {
      const [along, across] = at(share, side);
      return [along, landAt(along, across), across];
    },
  };
}

function edgeLines({ point }: Aimed): readonly Line[] {
  const { steps } = SHAPE;
  return SIDES.flatMap((side) =>
    (['bottomM', 'topM'] as const).flatMap((level) =>
      Array.from({ length: steps }, (_, step) => ({
        ...LOOKS.edge,
        from: point(step / steps, side, level),
        to: point((step + 1) / steps, side, level),
      })),
    ),
  );
}

function endLines({ point }: Aimed): readonly Line[] {
  const upright = SIDES.map((side) => ({
    ...LOOKS.end,
    from: point(1, side, 'bottomM'),
    to: point(1, side, 'topM'),
  }));
  const level = (['bottomM', 'topM'] as const).map((height) => ({
    ...LOOKS.end,
    from: point(1, -1, height),
    to: point(1, 1, height),
  }));
  return [...upright, ...level];
}

function postLines({ point, landed }: Aimed, distanceKm: number): readonly Line[] {
  const count = Math.ceil(distanceKm / POSTS.everyKm) - 1;
  const shares = Array.from({ length: count }, (_, n) => ((n + 1) * POSTS.everyKm) / distanceKm);
  const posts = shares
    .map((share) => ({
      ...LOOKS.post,
      from: landed(share, NEAR_SIDE),
      to: point(share, NEAR_SIDE, 'bottomM'),
    }))
    .filter(({ from, to }) => to[1] - from[1] > POSTS.leastM);
  const feet = [0, ...shares].map((share, index) => ({
    ...LOOKS.foot,
    from: landed(share, NEAR_SIDE),
    to: landed(shares[index] ?? 1, NEAR_SIDE),
  }));
  return [...posts, ...feet];
}

function poleLines(foot: Point, top: Point): readonly Line[] {
  const tickAt = ([x, y, z]: Point): Line => ({
    ...LOOKS.pole,
    from: [x - TICK_M, y, z],
    to: [x + TICK_M, y, z],
  });
  return [{ ...LOOKS.pole, from: foot, to: top }, tickAt(foot), tickAt(top)];
}

export class RadarBeam {
  readonly root = new Group();
  private readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly lines = new PixelLines('beamLines', MOST_LINES);
  private readonly reachKm = { value: 1 };
  private readonly shown = { value: 1 };
  private readonly landAt: LandAt;
  private reading: BeamReading = beamAt(SHAPE.leastKm);
  private readonly height = new Written(() => beamHeightText(this.reading), 'below', HEIGHT_STYLE);
  private shownKm = 0;

  constructor(landAt: LandAt) {
    this.landAt = landAt;
    this.mesh = new Mesh(
      beamGeometry(),
      new ShaderMaterial({
        ...GLOWING,
        vertexShader: BEAM_VERTEX,
        fragmentShader: BEAM_FRAGMENT,
        uniforms: { uReachKm: this.reachKm, uShown: this.shown },
        side: DoubleSide,
        depthTest: false,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => undefined;
    this.mesh.renderOrder = LAYERS.streams;
    this.lines.mesh.renderOrder = LAYERS.streams;
    this.root.name = 'radarBeam';
    this.root.add(this.mesh, this.lines.mesh, this.height.object);
  }

  set share(share: number) {
    this.shown.value = share;
    this.lines.share = share;
    this.height.object.element.style.opacity = String(share);
  }

  aim(reading: BeamReading): void {
    const { distanceKm } = reading;
    if (distanceKm === this.shownKm) return;
    this.shownKm = distanceKm;
    this.reading = reading;
    this.reachKm.value = distanceKm;
    this.height.write();
    const aimed = aimedFrom(distanceKm, this.landAt);
    const places = this.mesh.geometry.getAttribute('position') as BufferAttribute;
    CORNERS.forEach((corner, index) => places.setXYZ(index, ...aimed.point(...corner)));
    places.needsUpdate = true;
    const [foot, top] = [aimed.landed(1, NEAR_SIDE), aimed.point(1, NEAR_SIDE, 'centreM')];
    this.height.object.position.set(...foot);
    this.lines.draw([
      ...postLines(aimed, distanceKm),
      ...edgeLines(aimed),
      ...endLines(aimed),
      ...poleLines(foot, top),
    ]);
  }

  dispose(): void {
    this.height.dispose();
    this.lines.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
