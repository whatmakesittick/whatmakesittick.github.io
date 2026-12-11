import { BLOWER, CHEST, RESERVOIR, TRUNK_END_X } from '../../model/layout';

const [RX, , RZ] = RESERVOIR.centre;
const RIGHT = RX + RESERVOIR.widthM / 2;
const FEED_Y = 0.25;
const OUTLET_Y = 0.2;
const RISER_Z = -0.26;
const BOX_Y = (CHEST.palletBoxY[0] + CHEST.palletBoxY[1]) / 2;
const BOX_ENTRY_Z = 0.2;

type Triple = readonly [number, number, number];

export const WIND_SYSTEM = {
  baseY: [0.14, 0.18] as const,
  lidRestY: 0.31,
  lidM: 0.034,
  ductM: 0.12,
  riserZ: RISER_Z,
  regulator: [1.96, FEED_Y, BLOWER.centre[2]] as Triple,
  trunk: [
    { from: [RIGHT + 0.05, FEED_Y, BLOWER.centre[2]], to: [2.34, FEED_Y, BLOWER.centre[2]] },
    { from: [RIGHT + 0.05, OUTLET_Y, RISER_Z], to: [TRUNK_END_X, OUTLET_Y, RISER_Z] },
    { from: [TRUNK_END_X, OUTLET_Y, RISER_Z], to: [TRUNK_END_X, BOX_Y, RISER_Z] },
    { from: [TRUNK_END_X, BOX_Y, RISER_Z], to: [TRUNK_END_X, BOX_Y, BOX_ENTRY_Z] },
  ] as readonly { from: Triple; to: Triple }[],
  supply: [
    [BLOWER.centre[0], FEED_Y, 0.22],
    [BLOWER.centre[0], FEED_Y, BLOWER.centre[2]],
    [2.34, FEED_Y, BLOWER.centre[2]],
    [RIGHT, FEED_Y, BLOWER.centre[2]],
    [RX + 0.1, 0.25, RZ],
  ] as readonly Triple[],
  delivery: [
    [RX + 0.2, 0.23, RZ - 0.1],
    [RIGHT, OUTLET_Y, RISER_Z],
    [TRUNK_END_X, OUTLET_Y, RISER_Z],
    [TRUNK_END_X, BOX_Y, RISER_Z],
    [TRUNK_END_X, BOX_Y - 0.01, BOX_ENTRY_Z + 0.06],
    [TRUNK_END_X, 1.545, 0.45],
  ] as readonly Triple[],
} as const;
