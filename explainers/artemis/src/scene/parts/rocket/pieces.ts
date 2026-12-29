import type { Group, IUniform } from 'three';
import { anchorAt, namedGroup } from '@core/scene/parts';
import { PIECE_IDS } from '../../../ids';
import type { AssemblyState, PartId, PieceId } from '../../../ids';
import { PIECE_PIVOTS } from '../../../model/scale';
import { applyPiece } from '../../pose';
import { level } from '../context';
import type { PartContext } from '../context';
import { Skins } from '../skin';

export interface Piece {
  readonly id: PieceId;
  readonly group: Group;
  readonly fade: IUniform<number>;
  readonly skins: Skins;
  readonly pivot: number;
  anchor(part: PartId, along: number, side?: number, front?: number): void;
}

export type Pieces = Readonly<Record<PieceId, Piece>>;

function pieceOf(context: PartContext, id: PieceId, root: Group): Piece {
  const group = namedGroup(id, root);
  const fade = level(1);
  const [pivot] = PIECE_PIVOTS[id];
  return {
    id,
    group,
    fade,
    pivot,
    skins: new Skins(context, fade),
    anchor(part, along, side = 0, front = 0) {
      context.anchors.set(part, anchorAt(group, side, along - pivot, front));
    },
  };
}

export function buildPieces(context: PartContext, root: Group): Pieces {
  return Object.fromEntries(
    PIECE_IDS.map((id) => [id, pieceOf(context, id, root)]),
  ) as unknown as Pieces;
}

export function placePieces(pieces: Pieces, state: AssemblyState): void {
  PIECE_IDS.forEach((id) => {
    const reading = state.pieces[id];
    applyPiece(pieces[id].group, reading);
    pieces[id].fade.value = reading.fade;
  });
}
