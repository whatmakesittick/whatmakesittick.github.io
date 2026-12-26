import type { Group, IUniform } from 'three';
import { lerp, smoothstep } from '@core/math';
import { finishMesh } from '@core/scene/meshes';
import type { Steps } from '@core/scene/pacing';
import { anchorAt, namedGroup } from '@core/scene/parts';
import { DECK, DECK_UNITS_PER_METRE, DISH_ENLARGEMENT } from '../../model/layout';
import { FINISHES } from '../finishes';
import {
  fittingsGeometry,
  hullGeometry,
  lampsGeometry,
  mountGeometry,
  sailsGeometry,
  sparsGeometry,
  teakGeometry,
} from '../geometry/yacht';
import type { WaveUniforms } from './antennas';
import type { PartContext } from './context';
import { buildDish } from './dish';
import { planked, stitched } from './planks';

const HEADING = Math.PI / 4;
const BOAT_LABEL = [4.6, 7.5, 0.4] as const;
const FITTINGS_FROM = 0.02;
const DISH_LABEL = [1.32, -0.1, 0.6] as const;
const ANTENNAS_LABEL = [-1.05, 0, 0.45] as const;

export interface Boat {
  readonly group: Group;
  pose(smallScale: number, ashore: number, level: number): void;
  readonly dishY: number;
}

export function* buildBoat(
  context: PartContext,
  waves: WaveUniforms,
  onDeck: IUniform<number>,
): Steps<Boat> {
  const group = namedGroup('boat');
  const hull = namedGroup('hull', group);
  hull.rotation.y = HEADING;
  hull.scale.setScalar(DECK_UNITS_PER_METRE);
  const fittings = finishMesh(context, fittingsGeometry(), 'boat', FINISHES.steel);
  yield;
  hull.add(finishMesh(context, hullGeometry(), 'boat', FINISHES.hull), fittings);
  yield;
  hull.add(
    planked(context, finishMesh(context, teakGeometry(), 'boat', FINISHES.teak)),
    stitched(context, finishMesh(context, sailsGeometry(), 'boat', FINISHES.sails)),
  );
  yield;
  hull.add(
    finishMesh(context, sparsGeometry(), 'boat', FINISHES.spars),
    finishMesh(context, mountGeometry(), 'boat', FINISHES.steel),
    finishMesh(context, lampsGeometry(), 'boat', FINISHES.lamps),
  );
  yield;
  const dish = buildDish(context, waves, onDeck);
  dish.group.rotation.y = HEADING;
  group.add(dish.group);
  const { anchors } = context;
  const atSea = namedGroup('atSea', hull);
  anchors.set('boat', anchorAt(atSea, ...BOAT_LABEL));
  anchors.set('dish', anchorAt(dish.glow, ...DISH_LABEL));
  anchors.set('antennas', anchorAt(dish.glow, ...ANTENNAS_LABEL));
  let scale = 1;
  return {
    group,
    pose(smallScale, ashore, level) {
      scale = Math.exp(lerp(Math.log(smallScale), 0, ashore)) * smoothstep(level);
      group.scale.setScalar(Math.max(scale, 1e-5));
      dish.group.scale.setScalar(lerp(DISH_ENLARGEMENT, 1, ashore));
      dish.glow.visible = ashore > 0;
      atSea.visible = ashore < 1;
      fittings.visible = ashore > FITTINGS_FROM;
    },
    get dishY() {
      return DECK.dishFaceY * scale;
    },
  };
}
