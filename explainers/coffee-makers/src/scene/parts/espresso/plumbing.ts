import { Curve, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { clamp, lerp } from '@core/math';
import { mergeGeometries } from '../../geometry/merge';
import type { Vec3 } from '../../geometry/meshBuilder';
import { bentPath, halfStream, pipeShell, rod } from '../../geometry/sweep';

interface Knot {
  readonly curve: Curve<Vector3>;
  readonly t: number;
}

export const BEND = 0.006;
const BEND_STEPS = 6;
const MIN_LENGTH = 1e-6;

export const PIPE = { outer: 0.0042, inner: 0.003, water: 0.0028, radial: 8 } as const;

export const PIPE_RUNS = {
  supplyIn: [
    [0.1, 0.054, 0],
    [0.1, 0.009, 0],
    [0.045, 0.009, 0],
    [0.045, 0.021, 0],
  ],
  pumpToOpv: [
    [0.045, 0.1415, 0],
    [0.045, 0.1475, 0],
    [0.06, 0.1475, 0],
    [0.06, 0.1555, 0],
  ],
  opvToBoiler: [
    [0.0505, 0.168, 0],
    [0.025, 0.168, 0],
    [0.025, 0.29, 0],
    [-0.075, 0.29, 0],
    [-0.075, 0.2435, 0],
  ],
  opvReturn: [
    [0.06, 0.1945, 0],
    [0.06, 0.33, 0],
    [0.1, 0.33, 0],
    [0.1, 0.29, 0],
  ],
  boilerToValve: [
    [-0.026, 0.219, 0],
    [-0.0034, 0.219, 0],
  ],
  valveToGroup: [
    [0, 0.2045, 0],
    [0, 0.193, 0],
    [-0.0345, 0.193, 0],
  ],
  exhaust: [
    [0.003, 0.213, 0],
    [0.0145, 0.213, 0],
    [0.0145, 0.176, 0],
    [-0.01, 0.176, 0],
    [-0.01, 0.022, 0],
  ],
} as const satisfies Record<string, readonly Vec3[]>;

export const GROUP_PASSAGE: readonly Vec3[] = [
  [-0.0345, 0.193, 0],
  [-0.07, 0.193, 0],
  [-0.07, 0.1772, 0],
];

export const WATER_RUNS = {
  supply: [
    PIPE_RUNS.supplyIn,
    [
      [0.045, 0.1415, 0],
      [0.045, 0.1475, 0],
      [0.06, 0.1475, 0],
      [0.06, 0.168, 0],
      [0.025, 0.168, 0],
      [0.025, 0.29, 0],
      [-0.075, 0.29, 0],
      [-0.075, 0.2425, 0],
    ],
  ],
  fitting: [PIPE_RUNS.boilerToValve],
  groupLine: [
    [
      [0, 0.2215, 0],
      [0, 0.193, 0],
      [-0.07, 0.193, 0],
      [-0.07, 0.1772, 0],
    ],
  ],
} as const satisfies Record<string, readonly (readonly Vec3[])[]>;

export const GROUP_LINE_TOP = 0.2245;

class KnotPath extends Curve<Vector3> {
  readonly segments: number;
  private readonly knots: readonly Knot[];

  constructor(points: readonly Vec3[], bend: number) {
    super();
    const curves = bentPath(points, bend).curves.filter((curve) => curve.getLength() > MIN_LENGTH);
    const knots = curves.flatMap((curve) => {
      const steps = curve.type === 'LineCurve3' ? 1 : BEND_STEPS;
      return Array.from({ length: steps }, (_, step) => ({ curve, t: step / steps }));
    });
    this.knots = [...knots, { curve: curves[curves.length - 1], t: 1 }];
    this.segments = this.knots.length - 1;
  }

  getPoint(u: number, target = new Vector3()): Vector3 {
    const { curve, t } = this.locate(u);
    return curve.getPoint(t, target);
  }

  getPointAt(u: number, target?: Vector3): Vector3 {
    return this.getPoint(u, target);
  }

  getTangent(u: number, target = new Vector3()): Vector3 {
    const { curve, t } = this.locate(u);
    return curve.getTangent(t, target);
  }

  getTangentAt(u: number, target?: Vector3): Vector3 {
    return this.getTangent(u, target);
  }

  private locate(u: number): Knot {
    const scaled = clamp(u, 0, 1) * this.segments;
    const index = Math.min(Math.floor(scaled), this.segments - 1);
    const from = this.knots[index];
    const to = this.knots[index + 1];
    const end = to.curve === from.curve ? to.t : 1;
    return { curve: from.curve, t: lerp(from.t, end, scaled - index) };
  }
}

export function pipe(points: readonly Vec3[], radii = PIPE): BufferGeometry {
  const curve = new KnotPath(points, BEND);
  return pipeShell(curve, radii.outer, radii.inner, {
    segments: curve.segments,
    radial: PIPE.radial,
  });
}

export function tube(points: readonly Vec3[], radius: number, bend = BEND): BufferGeometry {
  const curve = new KnotPath(points, bend);
  return rod(curve, radius, { segments: curve.segments, radial: PIPE.radial * 2 });
}

export function waterIn(runs: readonly (readonly Vec3[])[], radius = PIPE.water): BufferGeometry {
  return mergeGeometries(
    runs.map((points) => {
      const curve = new KnotPath(points, BEND);
      return halfStream(curve, radius, { segments: curve.segments, radial: PIPE.radial });
    }),
  );
}
