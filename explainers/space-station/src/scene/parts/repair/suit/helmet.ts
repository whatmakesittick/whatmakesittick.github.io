import type { Matrix4 } from 'three';
import { SphereGeometry, Vector3 } from 'three';
import { FULL_TURN, lerp, smoothstep } from '@core/math';
import { ripple, sampleField } from '../../../geometry/repair/folds';
import { block, softBox } from '../../../geometry/repair/softBox';
import { drum, pipe, spot, turned } from '../../../geometry/repair/solids';
import { surfaceGeometry } from '../../../geometry/repair/surface';
import { at, bolt } from '../hardware';
import { CRUMPLE_TILE } from '../looks';
import type { Parts, RepairKit } from '../looks';
import { TONE } from '../tones';
import { BODY } from './figure';

const VISOR = { radius: 0.15, tall: 1.1, deep: 1.02, polar: 1.36, dip: 0.12 } as const;
const HOOD = {
  x: 0.178,
  y: 0.19,
  z: 0.195,
  exponent: 2.7,
  open: 1.24,
  rows: 60,
  cols: 88,
  lift: 0.012,
  back: -0.02,
} as const;
const RIM = { radius: 0.158, tube: 0.011, steps: 40 } as const;
const LAMP = { x: 0.207, y: 0.085, z: 0.07 } as const;
const QUARTER = Math.PI / 2;

function hoodGeometry(kit: RepairKit) {
  const direction = new Vector3();
  const { exponent } = HOOD;
  return surfaceGeometry({
    rows: Math.round(HOOD.rows * kit.detail),
    cols: Math.round(HOOD.cols * kit.detail),
    closed: true,
    point: (u, v, out) => {
      const polar = lerp(HOOD.open, Math.PI - 0.001, u);
      const turn = -v * FULL_TURN;
      direction.set(
        Math.sin(polar) * Math.sin(turn),
        Math.sin(polar) * Math.cos(turn),
        Math.cos(polar),
      );
      const { x, y, z } = direction;
      const reach =
        (Math.abs(x / HOOD.x) ** exponent +
          Math.abs(y / HOOD.y) ** exponent +
          Math.abs(z / HOOD.z) ** exponent) **
        (-1 / exponent);
      out.copy(direction).multiplyScalar(reach);
      out.y += HOOD.lift;
      out.z += HOOD.back * smoothstep(u, 0, 0.6);
    },
    uv: (u, v) => [v * 2, u * 1.1],
    height: (u, v) => {
      const free = smoothstep(u, 0, 0.1);
      const seam = Math.exp(-(((u - 0.34) / 0.012) ** 2));
      return (
        free * 1.5 * sampleField(kit.crumple, v * 2 + 0.2, u * 0.9 + 0.55) +
        0.003 * ripple(Math.sin(v * FULL_TURN) * 2, u * 6, Math.cos(v * FULL_TURN) * 2, 5) * free -
        seam * 0.003
      );
    },
    shade: (u) => (Math.abs(u - 0.34) < 0.009 ? [0.8, 0.79, 0.75] : [1, 0.995, 0.975]),
  });
}

function rimPoints(grow: number, z: number): (readonly [number, number, number])[] {
  return Array.from({ length: RIM.steps + 1 }, (_, i) => {
    const angle = (i / RIM.steps) * FULL_TURN;
    const { radius } = RIM;
    const y = Math.cos(angle) * (radius + grow) * VISOR.tall;
    return [Math.sin(angle) * (radius + grow), y, z + (y < 0 ? y * -0.12 : 0)] as const;
  });
}

function addLampBox(kit: RepairKit, parts: Parts, head: Matrix4, side: number): void {
  const place = at(head, [side * LAMP.x, LAMP.y, LAMP.z], 0, side * 0.1);
  const boxed = (
    size: readonly [number, number, number],
    where: readonly [number, number, number],
    seed: number,
  ) =>
    parts.add(
      'canvas',
      softBox({
        size,
        round: 0.009,
        cell: 0.009,
        tile: CRUMPLE_TILE / 2,
        height: ({ a, b, face, pillow }) =>
          0.8 * sampleField(kit.crumple, a * 2.4 + face * 0.2 + seed, b * 2.4 + seed) +
          pillow * 0.004,
      }),
      TONE.hardSuit,
      at(place, where),
    );
  boxed([0.062, 0.112, 0.1], [0, 0, -0.035], 0.1);
  boxed([0.058, 0.125, 0.085], [side * -0.004, 0.012, -0.145], 0.6);
  parts.add('metal', block(0.056, 0.1, 0.014, 0.004), TONE.steel, at(place, [0, -0.004, 0.021]));
  parts.add('metal', block(0.046, 0.034, 0.026, 0.004), TONE.plate, at(place, [0, 0.058, 0.016]));
  parts.add('rubber', drum(0.01, 0.006, 16), TONE.black, at(place, [0, 0.058, 0.028], QUARTER));
  [0.018, -0.022].forEach((y) => {
    parts.add(
      'metal',
      turned(
        [
          [0, 0.0185],
          [0.005, 0.0185],
          [0.005, 0.0155],
          [0.001, 0.013],
        ],
        24,
      ),
      TONE.dark,
      at(place, [0, y, 0.027], QUARTER),
    );
    parts.add('lamp', drum(0.0145, 0.004, 24), '#ffffff', at(place, [0, y, 0.0265], QUARTER));
  });
  [-1, 1].forEach((x) =>
    [-0.047, 0.037].forEach((y) =>
      bolt(parts, at(place, [x * 0.022, y, 0.028], QUARTER), 0.0022, TONE.dark),
    ),
  );
  parts.add(
    'metal',
    drum(0.017, 0.03, 20),
    TONE.aluminium,
    at(place, [side * -0.022, -0.052, 0], 0, 0, -side * QUARTER),
  );
}

export function addHelmet(kit: RepairKit, parts: Parts): void {
  const head = spot([0, BODY.helmet.y, BODY.helmet.z]);
  const bubble = new SphereGeometry(VISOR.radius, 56, 40, 0, FULL_TURN, 0, VISOR.polar);
  bubble.rotateX(QUARTER).scale(1, VISOR.tall, VISOR.deep).rotateX(VISOR.dip);
  parts.add('visor', bubble, '#ffffff', head);
  parts.add('canvas', hoodGeometry(kit), TONE.hardSuit, head);
  parts.add('paint', pipe(rimPoints(0.004, 0.046), RIM.tube, 14), TONE.hardSuit, head);
  parts.add('rubber', pipe(rimPoints(-0.007, 0.052), 0.0055, 10), TONE.black, head);
  parts.add('metal', pipe(rimPoints(0.013, 0.034), 0.004, 8), TONE.steel, head);
  const brow = softBox({
    size: [0.31, 0.062, 0.1],
    round: 0.014,
    cell: 0.012,
    tile: CRUMPLE_TILE / 2,
    height: ({ position: p }) =>
      -1.15 * p.x * p.x + 0.0035 * ripple(p.x * 22, p.y * 20, p.z * 22, 3),
  });
  parts.add('canvas', brow, TONE.hardSuit, at(head, [0, 0.186, 0.02], 0.1));
  parts.add(
    'metal',
    block(0.036, 0.034, 0.02, 0.004),
    TONE.dark,
    at(head, [-0.105, 0.188, 0.072], 0.1),
  );
  parts.add(
    'rubber',
    drum(0.009, 0.006, 16),
    TONE.black,
    at(head, [-0.105, 0.188, 0.081], QUARTER),
  );
  [-1, 1].forEach((side) => {
    addLampBox(kit, parts, head, side);
    const hinge = at(head, [side * 0.165, -0.035, 0.045], 0, 0, -side * QUARTER);
    parts.add('paint', drum(0.036, 0.018, 28, 0.25), TONE.hardSuit, hinge);
    parts.add('metal', drum(0.012, 0.022, 18), TONE.aluminium, hinge);
    parts.add(
      'paint',
      block(0.016, 0.07, 0.012, 0.004),
      TONE.hardSuit,
      at(head, [side * 0.178, 0.004, 0.04]),
    );
  });
}
