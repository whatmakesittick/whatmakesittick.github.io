import {
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ZeroFactor,
} from 'three';
import type { Mesh } from 'three';
import { STRUCTURE_GROUP, UNDIMMED_GROUP } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import { LAYERS } from '../constants';
import { landGeometry } from '../geometry/relief';
import { Solids } from '../geometry/solids';
import { DOME_FRAGMENT, DOME_VERTEX } from '../shaders/dome';
import { LAND_FRAGMENT, LAND_VERTEX } from '../shaders/land';
import { SOLID_FRAGMENT, SOLID_VERTEX } from '../shaders/solid';
import { TREE_FRAGMENT, TREE_VERTEX } from '../shaders/tree';
import { addBoulders } from './boulders';
import { addCabin } from './cabin';
import { drawn, shaded } from './context';
import type { GroundContext } from './context';
import { forest, treeCards } from './trees';
import { addTripod } from './tripod';

export const COVER = new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]);

const SOLID_EDGES = {
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: ZeroFactor,
  blendSrcAlpha: OneFactor,
  blendDstAlpha: OneMinusSrcAlphaFactor,
} as const;

const plainOnly = ({ software }: GroundContext): Record<string, number> =>
  software ? { PLAIN: 1 } : {};

export function* buildLand(context: GroundContext): Steps<Mesh> {
  const { relief, software, small } = context;
  const geometry = yield* landGeometry(relief, software || small);
  const material = shaded(context, UNDIMMED_GROUP, {
    vertexShader: LAND_VERTEX,
    fragmentShader: LAND_FRAGMENT,
    defines: plainOnly(context),
  });
  return drawn(context, 'land', geometry, material, LAYERS.land);
}

export function* buildThings(context: GroundContext): Steps<Mesh> {
  const { noise, relief } = context;
  const solids = new Solids();
  addCabin(solids, relief);
  yield;
  addTripod(solids, relief);
  addBoulders(solids, noise, relief);
  yield;
  const material = shaded(context, STRUCTURE_GROUP, {
    vertexShader: SOLID_VERTEX,
    fragmentShader: SOLID_FRAGMENT,
  });
  return drawn(context, 'things', solids.build(), material, LAYERS.solids);
}

export function buildTrees(context: GroundContext): Mesh {
  const { relief, software } = context;
  const material = shaded(context, UNDIMMED_GROUP, {
    vertexShader: TREE_VERTEX,
    fragmentShader: TREE_FRAGMENT,
    alphaToCoverage: !software,
    ...SOLID_EDGES,
    defines: plainOnly(context),
  });
  return drawn(context, 'trees', treeCards(forest(relief), relief), material, LAYERS.trees);
}

export function buildDome(context: GroundContext): Mesh {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(COVER, 3));
  const material = shaded(context, UNDIMMED_GROUP, {
    vertexShader: DOME_VERTEX,
    fragmentShader: DOME_FRAGMENT,
    depthWrite: false,
    defines: { SMOOTH: 1 },
  });
  return drawn(context, 'dome', geometry, material, LAYERS.dome);
}
