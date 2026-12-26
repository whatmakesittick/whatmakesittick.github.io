import { Group } from 'three';
import type { IUniform } from 'three';
import { extrudePlan, roundedRectShape } from '@core/scene/geometry/extrude';
import { finishMesh } from '@core/scene/meshes';
import { DECK, DISH } from '../../model/layout';
import { FINISHES } from '../finishes';
import { buildAntennas, buildSpill } from './antennas';
import type { WaveUniforms } from './antennas';
import type { PartContext } from './context';

const CORNER = 0.16;
const RIM = 0.035;
const BOARD_DEPTH = 0.03;
const DISC_DEPTH = 0.018;
const SPILL_LIFT = 0.004;

function plate(length: number, width: number, corner: number, bottom: number, top: number) {
  const [a, b] = [length / 2, width / 2];
  return extrudePlan(
    roundedRectShape({ minA: -a, minB: -b, maxA: a, maxB: b }, corner),
    bottom,
    top,
  );
}

export interface DishPart {
  readonly group: Group;
  readonly glow: Group;
}

export function buildDish(
  context: PartContext,
  waves: WaveUniforms,
  presence: IUniform<number>,
): DishPart {
  const { length, width, thickness } = DISH;
  const group = new Group();
  group.position.y = DECK.dishFaceY;
  const body = finishMesh(
    context,
    plate(length, width, CORNER, -thickness, -BOARD_DEPTH - 0.012),
    'dish',
    FINISHES.dish,
  );
  const board = finishMesh(
    context,
    plate(length - RIM, width - RIM, CORNER - RIM / 2, -BOARD_DEPTH - 0.012, -BOARD_DEPTH),
    'dish',
    FINISHES.board,
  );
  const antennas = buildAntennas(context, waves, presence);
  antennas.position.y = -DISC_DEPTH;
  antennas.renderOrder = 1;
  const cover = finishMesh(
    context,
    plate(length, width, CORNER, -BOARD_DEPTH - 0.012, 0),
    'dish',
    FINISHES.cover,
  );
  cover.renderOrder = 2;
  const spill = buildSpill(context, waves, presence);
  spill.position.y = SPILL_LIFT;
  spill.renderOrder = 3;
  const glow = new Group().add(antennas, spill);
  group.add(body, board, cover, glow);
  return { group, glow };
}
