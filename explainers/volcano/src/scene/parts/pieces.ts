import {
  DoubleSide,
  Group,
  IcosahedronGeometry,
  Mesh,
  QuadraticBezierCurve3,
  TubeGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry, ShaderMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { seededRandom } from '@core/random';
import type { PieceKind } from '../../ids';
import { PIECE } from '../../theme';
import { HAIR_FRAGMENT, HAIR_VERTEX, LUMP_FRAGMENT, LUMP_VERTEX } from '../shaders/pieceShader';
import { displayTone, shaded, unpicked } from './context';
import type { PartContext } from './context';

interface Stone {
  readonly ragged: number;
  readonly squat: number;
  readonly glowing: number;
  readonly pores: number;
  readonly pored: number;
  readonly open: number;
}

const STONES: Readonly<Record<Exclude<PieceKind, 'hair'>, Stone>> = {
  spatter: { ragged: 0.75, squat: 0.42, glowing: 1, pores: 0.5, pored: 0, open: 0 },
  cinder: { ragged: 1.2, squat: 0.12, glowing: 0, pores: 1.25, pored: 0.72, open: 0 },
  pumice: { ragged: 0.8, squat: 0.2, glowing: 0, pores: 2.1, pored: 0.4, open: 0 },
  reticulite: { ragged: 0.35, squat: 0.1, glowing: 0, pores: 0.62, pored: 0, open: 1 },
};
const PIECE_RADIUS = 1.3;
const LUMP_DETAIL = 10;
const HAIR = { strands: 34, long: 1.55, spread: 0.55, bow: 0.5, thick: 0.03, steps: 12, sides: 3 };
const HAIR_SEED = 11;

function hairGeometry(): BufferGeometry {
  const random = seededRandom(HAIR_SEED);
  const about = (size: number) => (random() - 0.5) * 2 * size;
  const strands = Array.from({ length: HAIR.strands }, () => {
    const long = HAIR.long * (0.6 + 0.4 * random());
    const end = () => about(HAIR.spread);
    const curve = new QuadraticBezierCurve3(
      new Vector3(-long, end(), end()),
      new Vector3(about(long / 2), about(HAIR.bow), about(HAIR.bow)),
      new Vector3(long, end(), end()),
    );
    return new TubeGeometry(curve, HAIR.steps, HAIR.thick, HAIR.sides);
  });
  const merged = mergeGeometries(strands);
  strands.forEach((strand) => strand.dispose());
  return merged;
}

export interface Pieces {
  readonly root: Group;
  show(kind: PieceKind): void;
}

export function buildPieces(context: PartContext): Pieces {
  const { tracker } = context;
  const root = new Group();
  root.scale.setScalar(PIECE_RADIUS);
  const drawn = (geometry: BufferGeometry, material: ShaderMaterial): Mesh => {
    const mesh = unpicked(new Mesh(tracker.track(geometry), material));
    root.add(mesh);
    return mesh;
  };
  const stone = {
    uTone: { value: displayTone(PIECE.cinder) },
    uRagged: { value: 0 },
    uSquat: { value: 0 },
    uGlowing: { value: 0 },
    uPores: { value: 1 },
    uPored: { value: 0 },
    uOpen: { value: 0 },
  };
  const lump = drawn(
    new IcosahedronGeometry(1, LUMP_DETAIL),
    shaded(context, UNDIMMED_GROUP, stone, {
      vertexShader: LUMP_VERTEX,
      fragmentShader: LUMP_FRAGMENT,
      side: DoubleSide,
    }),
  );
  const hair = drawn(
    hairGeometry(),
    shaded(
      context,
      UNDIMMED_GROUP,
      { uTone: { value: displayTone(PIECE.hair) } },
      { vertexShader: HAIR_VERTEX, fragmentShader: HAIR_FRAGMENT },
    ),
  );
  lump.name = 'lump';
  hair.name = 'strands';
  return {
    root,
    show(kind) {
      hair.visible = kind === 'hair';
      lump.visible = kind !== 'hair';
      if (kind === 'hair') return;
      const { ragged, squat, glowing, pores, pored, open } = STONES[kind];
      stone.uTone.value.copy(displayTone(PIECE[kind]));
      stone.uRagged.value = ragged;
      stone.uSquat.value = squat;
      stone.uGlowing.value = glowing;
      stone.uPores.value = pores;
      stone.uPored.value = pored;
      stone.uOpen.value = open;
    },
  };
}
