import { BufferAttribute, BufferGeometry, Mesh, Vector3 } from 'three';
import type { Object3D } from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { formatNumber } from '@core/format';
import { onLanguageChanged, t } from '@core/i18n';
import type { Rect } from '@core/scene/labelLayout';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { COLUMNS, COLUMN_AT, COLUMN_MARK_M, UMBRELLA_SHARE, toUnits } from '../../model';
import type { AssemblyState, ColumnId } from '../../ids';
import { DRAWING } from '../../theme';
import { LAYERS } from '../constants';
import type { Cover } from '../labelRoom';
import { RULER_FRAGMENT, RULER_VERTEX } from '../shaders/markShader';
import { createLens, displayTone, shaded, unpicked } from './context';
import type { PartContext, SceneUnit } from './context';

type Stroke = readonly [fromX: number, fromY: number, toX: number, toY: number];

const THICK = 0.35;
const TICK = 9;
const SHARE = 0.8;
const BESIDE: Readonly<Record<ColumnId, number>> = { helens: 52, pinatubo: 74 };
const SMALL_TICK = 0.55;
const METRES_PER_KM = 1000;
const NUMBER_STYLE = {
  padding: '0 7px',
  color: DRAWING.line,
  fontSize: '12px',
  fontWeight: '600',
  whiteSpace: 'nowrap',
  textShadow: '0 0 4px rgb(0 0 0 / 0.75)',
} as const;
const FOOT = new Vector3(...COLUMN_AT);
const NUMBER_PX: Readonly<Record<'left' | 'right', Rect>> = {
  left: { left: -52, right: 0, top: -9, bottom: 9 },
  right: { left: 0, right: 52, top: -9, bottom: 9 },
};
const LABEL_ASIDE_PX = 17;
const CORNERS = [0, 1, 2, 2, 1, 3] as const;

export function marksBelow(id: ColumnId): readonly number[] {
  const highest = COLUMNS[id].topM * (1 - UMBRELLA_SHARE);
  const count = Math.floor(highest / COLUMN_MARK_M);
  return Array.from({ length: count + 1 }, (_, index) => toUnits(index * COLUMN_MARK_M));
}

function strokesFor(id: ColumnId): readonly Stroke[] {
  const top = toUnits(COLUMNS[id].topM);
  const tickAt = (height: number, size: number): Stroke => [-size / 2, height, size / 2, height];
  return [
    [0, 0, 0, top],
    ...marksBelow(id).map((height) => tickAt(height, TICK)),
    tickAt(top, TICK * SMALL_TICK),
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

interface Numbers {
  readonly objects: readonly CSS2DObject[];
  readonly covers: readonly Cover[];
  place(beside: number, across: Vector3): void;
  dispose(): void;
}

function numbersFor(id: ColumnId): Numbers {
  const marks = marksBelow(id).slice(1);
  const objects = marks.map((height) => {
    const number = new CSS2DObject(document.createElement('span'));
    Object.assign(number.element.style, NUMBER_STYLE);
    number.position.y = height;
    return number;
  });
  const write = () =>
    objects.forEach(({ element }, index) => {
      const value = formatNumber(((index + 1) * COLUMN_MARK_M) / METRES_PER_KM);
      element.textContent = t('units.kilometres', { value });
    });
  write();
  const stopTranslating = onLanguageChanged(write);
  const covers = objects.map(() => ({ at: new Vector3(), radius: 0, aroundPx: NUMBER_PX.right }));
  return {
    objects,
    covers,
    place(beside, across) {
      const side = Math.sign(beside);
      objects.forEach((number, index) => {
        number.center.x = side > 0 ? 0 : 1;
        number.position.copy(across).multiplyScalar(beside + (side * TICK) / 2);
        number.position.y += marks[index];
        covers[index].at.copy(number.position).add(FOOT);
        covers[index].aroundPx = side > 0 ? NUMBER_PX.right : NUMBER_PX.left;
      });
    },
    dispose() {
      stopTranslating();
      objects.forEach(({ element }) => element.remove());
    },
  };
}

export interface Ruler extends SceneUnit {
  readonly mesh: Mesh;
  covers(): readonly Cover[];
}

export function buildRuler(context: PartContext, footLabel: Object3D): Ruler {
  const { tracker } = context;
  const lens = createLens();
  const uBeside = { value: 0 };
  const rulers = {
    helens: tracker.track(rulerGeometry('helens')),
    pinatubo: tracker.track(rulerGeometry('pinatubo')),
  };
  const numbers = {
    helens: tracker.track(numbersFor('helens')),
    pinatubo: tracker.track(numbersFor('pinatubo')),
  };
  let shown: Numbers = numbers.helens;
  const across = new Vector3();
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
  mesh.position.copy(FOOT);
  mesh.renderOrder = LAYERS.marks;
  mesh.add(...numbers.helens.objects, ...numbers.pinatubo.objects);
  mesh.onBeforeRender = (renderer, _scene, camera) => {
    lens.measure(renderer, camera);
    shown.place(uBeside.value, across.setFromMatrixColumn(camera.matrixWorld, 0));
    const perPx = (camera.position.distanceTo(FOOT) * renderer.getPixelRatio()) / lens.uPixel.value;
    footLabel.position.copy(across).multiplyScalar(-LABEL_ASIDE_PX * perPx);
  };
  return {
    mesh,
    covers: () => (mesh.visible ? shown.covers : []),
    setState({ column, look }: AssemblyState) {
      mesh.visible = column !== null;
      if (!column) return;
      mesh.geometry = rulers[column];
      shown = numbers[column];
      Object.values(numbers).forEach((set) =>
        set.objects.forEach((number) => {
          number.visible = set === shown;
        }),
      );
      uBeside.value = BESIDE[column] * (look === 'cut' ? -1 : 1);
    },
  };
}
