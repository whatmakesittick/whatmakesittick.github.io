import { BufferAttribute, BufferGeometry, Mesh } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { COLUMNS, COLUMN_AT, COLUMN_MARK_M, UMBRELLA_SHARE, toUnits } from '../../model';
import type { AssemblyState, ColumnId } from '../../ids';
import { DRAWING } from '../../theme';
import { LAYERS } from '../constants';
import { RULER_FRAGMENT, RULER_VERTEX } from '../shaders/markShader';
import { createLens, displayTone, shaded, unpicked } from './context';
import type { PartContext, SceneUnit } from './context';

type Stroke = readonly [fromX: number, fromY: number, toX: number, toY: number];

const THICK = 0.35;
const TICK = 9;
const SHARE = 0.8;
const BESIDE: Readonly<Record<ColumnId, number>> = { helens: 52, pinatubo: 74 };
const CORNERS = [0, 1, 2, 2, 1, 3] as const;

export function marksBelow(id: ColumnId): readonly number[] {
  const highest = COLUMNS[id].topM * (1 - UMBRELLA_SHARE);
  const count = Math.floor(highest / COLUMN_MARK_M);
  return Array.from({ length: count + 1 }, (_, index) => toUnits(index * COLUMN_MARK_M));
}

function strokesFor(id: ColumnId): readonly Stroke[] {
  const marks = marksBelow(id);
  return [
    [0, 0, 0, marks[marks.length - 1]],
    ...marks.map((height): Stroke => [-TICK / 2, height, TICK / 2, height]),
  ];
}

function rulerGeometry(id: ColumnId): BufferGeometry {
  const strokes = strokesFor(id);
  const places: number[] = [];
  const outward: number[] = [];
  const index: number[] = [];
  strokes.forEach(([fromX, fromY, toX, toY], stroke) => {
    places.push(fromX, fromY, THICK, fromX, fromY, THICK, toX, toY, THICK, toX, toY, THICK);
    outward.push(...(fromX === toX ? [-1, -1, 1, -1, -1, 1, 1, 1] : [-1, 1, -1, -1, 1, 1, 1, -1]));
    index.push(...CORNERS.map((corner) => stroke * 4 + corner));
  });
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(new Float32Array(places), 3))
    .setAttribute('uv', new BufferAttribute(new Float32Array(outward), 2))
    .setIndex(index);
}

export interface Ruler extends SceneUnit {
  readonly mesh: Mesh;
}

export function buildRuler(context: PartContext): Ruler {
  const { tracker } = context;
  const lens = createLens();
  const uBeside = { value: 0 };
  const rulers = {
    helens: tracker.track(rulerGeometry('helens')),
    pinatubo: tracker.track(rulerGeometry('pinatubo')),
  };
  const mesh = unpicked(
    new Mesh(
      rulers.helens,
      shaded(
        context,
        UNDIMMED_GROUP,
        {
          uTone: { value: displayTone(DRAWING.line) },
          uShare: { value: SHARE },
          uPixel: lens.uPixel,
          uBeside,
        },
        {
          transparent: true,
          depthWrite: false,
          vertexShader: RULER_VERTEX,
          fragmentShader: RULER_FRAGMENT,
        },
      ),
    ),
  );
  mesh.name = 'ruler';
  mesh.position.set(...COLUMN_AT);
  mesh.renderOrder = LAYERS.marks;
  mesh.onBeforeRender = (renderer, _scene, camera) => lens.measure(renderer, camera);
  return {
    mesh,
    setState({ column, look }: AssemblyState) {
      mesh.visible = column !== null;
      if (!column) return;
      mesh.geometry = rulers[column];
      uBeside.value = BESIDE[column] * (look === 'cut' ? -1 : 1);
    },
  };
}
