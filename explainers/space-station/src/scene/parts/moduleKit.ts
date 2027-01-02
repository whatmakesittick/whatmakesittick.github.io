import { Matrix4, Vector3 } from 'three';
import { FULL_TURN } from '@core/math';
import type { Random } from '@core/random';
import { toScene } from '../../model/frame';
import type { ScenePoint } from '../../model/frame';
import type { ModulePlace } from '../../model/layout';
import { LOOKS } from '../finishes';
import type { Bin, Look } from '../geometry/bin';
import { onDrum } from '../geometry/plates';
import type { Barrel } from '../geometry/plates';
import { between, handrail } from './fittings';
import { TONES } from './moduleLooks';

const BIN_NAMES = ['plate', 'metal', 'cloth', 'patch', 'cells', 'cellBacks', 'fine'] as const;
export type BinName = (typeof BIN_NAMES)[number];
export type ModuleBins = Readonly<Record<BinName, Bin>>;

export interface Kit {
  readonly bins: ModuleBins;
  readonly random: Random;
  readonly rich: boolean;
}

export type KitBuilder = (kit: Kit) => void;

export function mapBins(make: (name: BinName) => Bin): ModuleBins {
  return Object.fromEntries(BIN_NAMES.map((name) => [name, make(name)])) as ModuleBins;
}

export function moved(kit: Kit, matrix: Matrix4): Kit {
  return { ...kit, bins: mapBins((name) => kit.bins[name].at(matrix)) };
}

const ZENITH = new Vector3(0, 1, 0);
const FORWARD = new Vector3(1, 0, 0);
const STEEP = 0.9;

function axisFrame(from: ScenePoint, to: ScenePoint): Matrix4 {
  const axis = new Vector3(...to).sub(new Vector3(...from)).normalize();
  const reference = (Math.abs(axis.y) > STEEP ? FORWARD : ZENITH).clone();
  reference.addScaledVector(axis, -reference.dot(axis)).normalize();
  const side = new Vector3().crossVectors(reference, axis);
  return new Matrix4().makeBasis(reference, axis, side).setPosition(...from);
}

export function placeLength({ from, to }: ModulePlace): number {
  return Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
}

export function inPlace(kit: Kit, { from, to }: ModulePlace): Kit {
  return moved(kit, axisFrame(toScene(from), toScene(to)));
}

export function radial(angle: number): ScenePoint {
  return [Math.cos(angle), 0, Math.sin(angle)];
}

export function ring(bin: Bin, look: Look, barrel: Barrel, sides: number, capped = false): void {
  const { from, to, radius, endRadius = radius } = barrel;
  bin.strut(look, [0, from, 0], [0, to, 0], radius, { sides, capped, endRadius });
}

const LID = 0.03;

export function lid(bin: Bin, look: Look, radius: number, along: number, sides: number): void {
  bin.strut(look, [0, along - LID / 2, 0], [0, along + LID / 2, 0], radius, {
    sides,
    capped: true,
  });
}

export function railAlong(kit: Kit, radius: number, angle: number, from: number, to: number): void {
  handrail(kit.bins.fine, onDrum(radius, angle, from), onDrum(radius, angle, to), radial(angle));
}

export function railAround(
  kit: Kit,
  radius: number,
  angle: number,
  along: number,
  length: number,
): void {
  const half = length / 2 / radius;
  handrail(
    kit.bins.fine,
    onDrum(radius, angle - half, along),
    onDrum(radius, angle + half, along),
    radial(angle),
  );
}

const SMALL_BUTTON = 0.05;
const LARGE_BUTTON = 0.16;

function buttonSides(size: number): number {
  if (size > LARGE_BUTTON) return 18;
  return size > SMALL_BUTTON ? 8 : 5;
}

export function button(
  bin: Bin,
  look: Look,
  radius: number,
  angle: number,
  along: number,
  size: number,
  lift = 0.03,
): void {
  bin.strut(look, onDrum(radius - 0.05, angle, along), onDrum(radius + lift, angle, along), size, {
    sides: buttonSides(size),
    capped: true,
  });
}

const HATCH_RADIUS = 1.05;

export function hatch(kit: Kit, at: ScenePoint, out: ScenePoint): void {
  const { metal } = kit.bins;
  const tip: ScenePoint = [at[0] + out[0], at[1] + out[1], at[2] + out[2]];
  const local = moved(kit, axisFrame(at, tip)).bins;
  const sides = kit.rich ? 28 : 14;
  metal.revolve(
    TONES.ringGrey,
    at,
    tip,
    [
      [-0.3, HATCH_RADIUS * 1.12],
      [0.12, HATCH_RADIUS * 1.1],
      [0.14, HATCH_RADIUS * 0.94],
    ],
    sides,
  );
  metal.revolve(
    TONES.hatchTan,
    at,
    tip,
    [
      [0.1, HATCH_RADIUS * 0.94],
      [0.15, HATCH_RADIUS * 0.6],
    ],
    sides,
  );
  metal.revolve(
    TONES.hatchDark,
    at,
    tip,
    [
      [0.155, HATCH_RADIUS * 0.6],
      [0.17, HATCH_RADIUS * 0.36],
      [0.2, HATCH_RADIUS * 0.32],
      [0.2, 0],
    ],
    sides,
  );
  if (!kit.rich) return;
  for (let i = 0; i < 16; i += 1)
    local.fine.box(
      TONES.recess,
      onDrum(HATCH_RADIUS * 0.8, (i / 16) * FULL_TURN, 0.14),
      [0.07, 0.05, 0.07],
    );
  for (let i = 0; i < 4; i += 1) {
    const angle = ((i + 0.5) / 4) * FULL_TURN;
    local.metal.box(LOOKS.greyPaint, onDrum(HATCH_RADIUS * 1.12, angle, 0.02), [0.2, 0.26, 0.4], {
      turn: [0, -angle, 0],
    });
  }
}

export const THIN_CABLE_SIDES = 3;

export function sprinkle(kit: Kit, radius: number, from: number, to: number, count: number): void {
  const { random, bins } = kit;
  for (let i = 0; i < count; i += 1) {
    const angle = random() * FULL_TURN;
    const along = between(random, from, to);
    const kind = random();
    if (kind < 0.42) {
      button(bins.fine, TONES.fitting, radius, angle, along, 0.08, 0.03);
      button(bins.fine, TONES.seam, radius, angle, along, 0.035, 0.036);
    } else if (kind < 0.72) {
      bins.fine.box(
        random() < 0.5 ? LOOKS.aluminium : LOOKS.warmWhite,
        onDrum(radius + 0.05, angle, along),
        [between(random, 0.08, 0.2), between(random, 0.12, 0.45), between(random, 0.1, 0.3)],
        { turn: [0, -angle, 0], shade: between(random, 0.75, 1) },
      );
    } else if (kind < 0.84) {
      railAround(kit, radius, angle, along, between(random, 0.45, 0.8));
    } else {
      const reach = between(random, 0.5, 1.4);
      const swing = between(random, -0.35, 0.35);
      bins.fine.cable(
        LOOKS.cable,
        [
          onDrum(radius + 0.02, angle, along),
          onDrum(radius + 0.1, angle + swing * 0.5, along + reach * 0.4),
          onDrum(radius + 0.02, angle + swing, along + reach),
        ],
        0.016,
        THIN_CABLE_SIDES,
      );
    }
  }
}

export function neckCables(
  kit: Kit,
  radius: number,
  along: number,
  reach: number,
  count: number,
): void {
  const { random, bins } = kit;
  for (let i = 0; i < count; i += 1) {
    const angle = ((i + random() * 0.7) / count) * FULL_TURN;
    const drift = between(random, -0.25, 0.25);
    bins.fine.cable(
      random() < 0.75 ? LOOKS.cable : LOOKS.tan,
      [
        onDrum(radius, angle, along - reach),
        onDrum(radius * between(random, 0.72, 0.95), angle + drift * 0.5, along),
        onDrum(radius, angle + drift, along + reach),
      ],
      between(random, 0.016, 0.035),
    );
  }
}
