import type { Side } from '../../../model/layout';
import { EXCHANGERS } from '../../../model/site';
import type { Bin } from '../../geometry/bin';
import { handrail } from '../fittings';
import { Vector3 } from 'three';
import { exchangerPorts, PIPE } from './places';
import { coupling } from './pipes';
import { GEAR } from './tones';

const LAYERS = 45;
const CORE = { wide: 0.78, tall: 0.8, deep: 0.9 } as const;
const PLATE = 0.014;

export function buildExchanger(bin: Bin, side: Side): void {
  const { centre, size } = EXCHANGERS[side];
  const [x, y, z] = centre;
  const [deep, tall, wide] = size;
  const [halfX, halfY, halfZ] = [deep / 2, tall / 2, wide / 2];
  const step = (deep * CORE.deep) / LAYERS;
  for (let i = 0; i < LAYERS; i += 1)
    bin.box(
      i % 2 ? GEAR.tube : GEAR.plate,
      [x - (deep * CORE.deep) / 2 + (i + 0.5) * step, y, z],
      [
        step * (i % 2 ? 0.9 : 0.55),
        tall * CORE.tall,
        wide * (i % 2 ? CORE.wide : CORE.wide - 0.04),
      ],
      { shade: i % 2 ? 1 : 0.55 },
    );
  for (const up of [-1, 1]) {
    bin.box(GEAR.housing, [x, y + up * halfY, z], [deep * 1.1, PLATE, wide]);
    for (const dz of [-1, 1])
      bin.box(
        GEAR.bracket,
        [x, y + up * (halfY - 0.03), z + dz * halfZ * 0.96],
        [deep, 0.06, 0.02],
      );
  }
  for (const dz of [-1, 1]) {
    for (const dx of [-1, 1])
      bin.box(
        GEAR.bracket,
        [x + dx * halfX * 0.94, y, z + dz * halfZ * 0.96],
        [0.022, tall, 0.022],
      );
    bin.strut(
      GEAR.bracket,
      [x - halfX * 0.9, y - halfY, z + dz * halfZ * 0.97],
      [x - halfX * 0.9, y + halfY, z + dz * halfZ * 0.97],
      0.008,
    );
    for (const up of [-0.8, 0.8])
      bin.strut(
        GEAR.bracket,
        [x + halfX * 0.8, y + up * halfY, z + dz * halfZ * 0.8],
        [x + halfX + 0.12, y + up * halfY * 0.9, z + dz * halfZ * 0.6],
        0.013,
        { sides: 6 },
      );
  }
  bin.box(
    GEAR.housing,
    [x - halfX - 0.045, y - halfY * 0.55, z - halfZ * 0.52],
    [0.1, 0.17, 0.15],
    {
      soft: 0.012,
    },
  );
  bin.strut(
    GEAR.fitting,
    [x - halfX - 0.04, y + halfY * 0.45, z - halfZ * 0.7],
    [x - halfX - 0.04, y + halfY * 0.45, z - halfZ * 0.1],
    0.034,
    { sides: 12, capped: true },
  );
  const up = new Vector3(0, 1, 0);
  Object.values(exchangerPorts(side)).forEach((port) => coupling(bin, port, up, PIPE.ammonia));
  handrail(
    bin,
    [x - halfX, y - halfY * 0.75, z + halfZ * 0.8],
    [x - halfX, y + halfY * 0.75, z + halfZ * 0.8],
    [-1, 0, 0],
  );
}
