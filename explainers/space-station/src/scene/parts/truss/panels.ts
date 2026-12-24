import type { Random } from '@core/random';
import type { ScenePoint } from '../../../model/frame';
import { LOOKS } from '../../finishes';
import type { Bin } from '../../geometry/bin';
import { between, faceSize, handrail, onFace, pick } from '../fittings';
import type { Face } from '../fittings';
import { wrapped } from './bins';
import type { Bins } from './bins';

const COVER = { thick: 0.05, soft: 0.05 } as const;

export function faces(
  sign: number,
  start: number,
  halfWidth: number,
  halfHeight: number,
): Record<'top' | 'bottom' | 'front' | 'back', Face> {
  const along: ScenePoint = [0, 0, sign];
  const z = sign * start;
  return {
    top: { origin: [0, halfHeight, z], along, across: [1, 0, 0], out: [0, 1, 0] },
    bottom: { origin: [0, -halfHeight, z], along, across: [1, 0, 0], out: [0, -1, 0] },
    front: { origin: [halfWidth, 0, z], along, across: [0, 1, 0], out: [1, 0, 0] },
    back: { origin: [-halfWidth, 0, z], along, across: [0, 1, 0], out: [-1, 0, 0] },
  };
}

export function frameRing(bin: Bin, z: number, w: number, h: number, thick: number): void {
  const look = LOOKS.aluminium;
  bin.box(look, [0, h, z], [w * 2 + thick, thick, thick]);
  bin.box(look, [0, -h, z], [w * 2 + thick, thick, thick]);
  bin.box(look, [w, 0, z], [thick, h * 2, thick]);
  bin.box(look, [-w, 0, z], [thick, h * 2, thick]);
  bin.box(look, [0, 0, z], [w * 2, thick * 0.6, thick * 0.6]);
}

export function covers(
  cloth: Bin,
  face: Face,
  random: Random,
  bays: number,
  bay: number,
  width: number,
  share: number,
): void {
  for (let i = 0; i < bays; i += 1) {
    const split = random() < 0.5 ? 1 : 2;
    for (let k = 0; k < split; k += 1) {
      if (random() > share) continue;
      const long = bay / split - between(random, 0.05, 0.2);
      const wide = width * between(random, 0.82, 1);
      const lift = between(random, 0.05, 0.13);
      const centre = onFace(
        face,
        i * bay + (bay * (k + 0.5)) / split,
        between(random, -0.06, 0.06),
        lift,
      );
      cloth.box(
        LOOKS.warmWhite,
        centre,
        faceSize(face, long, wide, COVER.thick + between(random, 0, 0.1)),
        {
          soft: COVER.soft,
          shade: between(random, 0.82, 1.02),
          uv: [1 / 2.4, 1 / 2.4],
          uvOffset: [random(), random()],
        },
      );
    }
  }
}

export function equipment(
  b: Bins,
  face: Face,
  random: Random,
  length: number,
  width: number,
  count: number,
): void {
  for (let i = 0; i < count; i += 1) {
    const long = between(random, 0.6, 1.5);
    const wide = between(random, 0.5, Math.min(1.3, width * 0.7));
    const thick = between(random, 0.25, 0.7);
    const a = ((i + between(random, 0.25, 0.75)) * length) / count;
    const across = between(random, -(width - wide) / 2, (width - wide) / 2);
    const centre = onFace(face, a, across, thick / 2);
    const size = faceSize(face, long, wide, thick);
    if (random() < 0.62)
      wrapped(b, random, pick(random, [LOOKS.warmWhite, LOOKS.ivory, LOOKS.ivory]), centre, size);
    else {
      const look = pick(random, [LOOKS.aluminium, LOOKS.machined, LOOKS.greyPaint]);
      b.metal.box(look, centre, size, { shade: between(random, 0.75, 1) });
      const fins = Math.floor(long / 0.09);
      if (random() < 0.4)
        for (let k = 0; k < fins; k += 1)
          b.fine.box(
            LOOKS.machined,
            onFace(face, a - long / 2 + (k + 0.5) * 0.09, across, thick + 0.03),
            faceSize(face, 0.015, wide * 0.92, 0.06),
          );
    }
    handrail(
      b.fine,
      onFace(face, a - long * 0.35, across + wide * 0.42, thick),
      onFace(face, a + long * 0.35, across + wide * 0.42, thick),
      face.out,
    );
  }
}

export function plating(
  b: Bins,
  face: ReturnType<typeof faces>,
  random: Random,
  length: number,
  half: number,
): void {
  for (const side of [face.front, face.back, face.top, face.bottom])
    for (const t of [0.27, 0.73])
      b.metal.box(
        LOOKS.shield,
        onFace(side, length * t, 0, 0.09),
        faceSize(side, length * 0.42, half * 1.9, 0.03),
        {
          shade: between(random, 0.7, 0.92),
          uv: [0.3, 0.3],
          uvOffset: [random(), random()],
        },
      );
}
