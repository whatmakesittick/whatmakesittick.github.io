import { Group } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { finishMesh } from '@core/scene/meshes';
import type { Steps } from '@core/scene/pacing';
import { bushesGeometry, scatterBushes } from '../../geometry/site/bushes';
import {
  SCRUB_CARDS,
  TREE_LINE,
  cardsGeometry,
  scatterScrubCards,
  scatterTreeLine,
} from '../../geometry/site/cards';
import { groundGeometry } from '../../geometry/site/groundGrid';
import { tracksGeometry } from '../../geometry/site/tracks';
import type { WorldContext } from '../context';
import { WORLD_FINISHES, cardFinish, decalFinish, groundFinish } from './finishes';

export function* createGround(context: WorldContext): Steps<Group> {
  const ground = new Group();
  ground.name = 'ground';
  const { scrub, bushCards, treeCards, tracks } = context.site;
  ground.add(finishMesh(context, groundGeometry(), UNDIMMED_GROUP, groundFinish(scrub)));
  yield;
  ground.add(finishMesh(context, tracksGeometry(), UNDIMMED_GROUP, decalFinish(tracks)));
  yield;
  ground.add(
    finishMesh(context, bushesGeometry(scatterBushes()), UNDIMMED_GROUP, WORLD_FINISHES.bushes),
  );
  yield;
  ground.add(
    finishMesh(
      context,
      cardsGeometry(scatterScrubCards(), SCRUB_CARDS.sink, SCRUB_CARDS.tint),
      UNDIMMED_GROUP,
      cardFinish(bushCards),
    ),
  );
  yield;
  ground.add(
    finishMesh(
      context,
      cardsGeometry(scatterTreeLine(), TREE_LINE.sink, TREE_LINE.tint),
      UNDIMMED_GROUP,
      cardFinish(treeCards),
    ),
  );
  return ground;
}
