import { Vector3 } from 'three';
import type { BufferGeometry, Object3D } from 'three';
import { clamp } from '@core/math';
import { anchorAt } from '@core/scene/parts';
import type { AssemblyState, PartId } from '../../ids';
import { CASE, CHEST, CHEST_TOP_Y, KEYBOARD } from '../../model/layout';
import { CASE_HALF_X } from '../constants';
import { prism, rod, slab } from '../geometry/solids';
import type { Point } from '../geometry/solids';
import { Batch, namedGroup } from './context';
import type { PartContext, SceneUnit } from './context';
import { ALL_PIPES, topY } from './pipeTable';

const PANEL_M = 0.028;
const POST_M = 0.085;
const PLINTH_Y = 0.07;
const LOWER_TOP_Y = 0.7;
const PANELS = 8;
const FIELD_INSET_M = 0.07;
const COVER_Z = [0.652, 0.676] as const;
const COVER_Y = [1.045, CHEST.palletBoxY[0]] as const;
const KEY_POCKET_X = 0.6;
const CORNICE = {
  clearanceM: 0.14,
  heightM: 0.085,
  minY: 2.3,
  samples: 48,
  passes: 14,
  reachM: 2.2,
  windowM: 0.2,
  z: [0.55, 0.63] as const,
} as const;
const OVERHANG_M = 0.045;

function envelope(x: number): number {
  const near = ALL_PIPES.filter((pipe) => Math.abs(pipe.x - x) < CORNICE.windowM);
  const reach = near.length > 0 ? Math.max(...near.map(topY)) : 0;
  return Math.min(CASE.topY - CORNICE.heightM, Math.max(CORNICE.minY, reach + CORNICE.clearanceM));
}

function corniceLine(): Point[] {
  const edge = CASE_HALF_X + OVERHANG_M;
  const raw = Array.from({ length: CORNICE.samples + 1 }, (_, index) => {
    const x = -edge + (2 * edge * index) / CORNICE.samples;
    return [x, envelope(clamp(x, -CORNICE.reachM, CORNICE.reachM))] as Point;
  });
  let smooth = raw.map(([, y]) => y);
  for (let pass = 0; pass < CORNICE.passes; pass += 1) {
    smooth = smooth.map((y, index) => {
      const before = smooth[Math.max(0, index - 1)];
      const after = smooth[Math.min(smooth.length - 1, index + 1)];
      return (before + 2 * y + after) / 4;
    });
  }
  const short = Math.max(...raw.map(([, y], index) => y - smooth[index]));
  const lift = Math.min(short, CASE.topY - CORNICE.heightM - Math.max(...smooth));
  return raw.map(([x], index) => [x, smooth[index] + lift] as Point);
}

function band(line: readonly Point[], lift: number, height: number, z: readonly [number, number]) {
  const lower = line.map(([x, y]) => [x, y + lift] as Point);
  const upper = [...lower].reverse().map(([x, y]) => [x, y + height] as Point);
  return prism([...lower, ...upper], z[0], z[1]);
}

function post(x: number, z: number, height: number): BufferGeometry[] {
  const half = POST_M / 2;
  return [
    slab(x - half, x + half, 0, height, z - half, z + half),
    slab(x - half * 1.35, x + half * 1.35, 0, 0.12, z - half * 1.35, z + half * 1.35),
    slab(x - half * 1.4, x + half * 1.4, height, height + 0.04, z - half * 1.4, z + half * 1.4),
    rod(new Vector3(x, height + 0.04, z), new Vector3(x, height + 0.09, z), 0.026, 12),
  ];
}

function panelledFront(batch: Batch): void {
  const z = CASE.lowerFrontZ;
  batch.add(
    'case',
    'oakDark',
    slab(-CASE_HALF_X, CASE_HALF_X, 0, LOWER_TOP_Y, z - PANEL_M, z - 0.01),
  );
  const width = (2 * CASE_HALF_X) / PANELS;
  for (let panel = 0; panel < PANELS; panel += 1) {
    const x = -CASE_HALF_X + panel * width;
    batch.add(
      'case',
      'oak',
      slab(
        x + FIELD_INSET_M,
        x + width - FIELD_INSET_M,
        PLINTH_Y + FIELD_INSET_M,
        LOWER_TOP_Y - FIELD_INSET_M,
        z - 0.012,
        z + 0.004,
      ),
    );
    batch.add('case', 'oak', slab(x - 0.025, x + 0.025, 0, LOWER_TOP_Y, z - 0.012, z));
  }
  batch.add('case', 'oak', slab(-CASE_HALF_X, CASE_HALF_X, 0, PLINTH_Y, z - 0.012, z + 0.012));
  batch.add(
    'case',
    'oak',
    slab(-CASE_HALF_X, CASE_HALF_X, LOWER_TOP_Y - 0.05, LOWER_TOP_Y, z - 0.012, z + 0.014),
  );
}

function actionCover(batch: Batch): void {
  const [back, front] = COVER_Z;
  const [bottom, top] = COVER_Y;
  batch.add('case', 'oak', slab(-CASE_HALF_X, CASE_HALF_X, bottom, top, back, front));
  [-1, 1].forEach((side) => {
    const [near, far] = [side * KEY_POCKET_X, side * CASE_HALF_X];
    const [minX, maxX] = [Math.min(near, far), Math.max(near, far)];
    batch.add('case', 'oak', slab(minX, maxX, LOWER_TOP_Y, bottom, back, front));
    for (let panel = 0; panel < 3; panel += 1) {
      const width = (maxX - minX) / 3;
      const x = minX + panel * width;
      batch.add(
        'case',
        'oakDark',
        slab(x + 0.06, x + width - 0.06, 0.8, top - 0.07, front, front + 0.006),
      );
    }
    batch.add(
      'case',
      'oak',
      slab(
        Math.min(near, near + side * 0.04),
        Math.max(near, near + side * 0.04),
        LOWER_TOP_Y,
        bottom,
        KEYBOARD.pivotZ,
        back,
      ),
    );
  });
  batch.add('case', 'oakDark', slab(-0.34, 0.34, 1.09, 1.38, front, front + 0.008));
  batch.add('case', 'pine', slab(-0.37, 0.37, 1.07, 1.092, front, front + 0.05));
}

export function buildCase(context: PartContext): SceneUnit {
  const root = namedGroup('case');
  const fixed = namedGroup('caseFixed');
  const front = namedGroup('caseFront');
  const nearSide = namedGroup('caseNearSide');
  const rightPosts = namedGroup('caseRightPosts');
  const cornice = namedGroup('caseCornice');
  const shellBatch = new Batch(context);
  const line = corniceLine();
  const leftTop = line[0][1];
  const rightTop = line[line.length - 1][1];
  const [backZ, frontZ] = [CASE.backZ, CASE.lowerFrontZ];
  shellBatch.add(
    'case',
    'oakDark',
    slab(-CASE_HALF_X, CASE_HALF_X, 0, CHEST_TOP_Y, backZ, backZ + 0.02),
  );
  shellBatch.add(
    'case',
    'oak',
    slab(-CASE_HALF_X - PANEL_M, -CASE_HALF_X, 0, CHEST_TOP_Y, backZ, frontZ),
  );
  shellBatch.add(
    'case',
    'oakDark',
    slab(-CASE_HALF_X - PANEL_M - 0.006, -CASE_HALF_X - PANEL_M, 0.2, 1.4, -0.3, 0.4),
  );
  shellBatch.add(
    'case',
    'oakDark',
    slab(-CASE_HALF_X, CASE_HALF_X, 0, PLINTH_Y, backZ, backZ + 0.1),
  );
  [frontZ + 0.06, backZ].forEach((z) =>
    post(-CASE_HALF_X - 0.015, z, leftTop).forEach((part) => shellBatch.add('case', 'oak', part)),
  );
  shellBatch.flush(fixed);

  const posts = new Batch(context);
  [frontZ + 0.06, backZ].forEach((z) =>
    post(CASE_HALF_X + 0.015, z, rightTop).forEach((part) => posts.add('case', 'oak', part)),
  );
  posts.flush(rightPosts);

  const crown = new Batch(context);
  crown.add('case', 'oak', band(line, 0, CORNICE.heightM, CORNICE.z));
  crown.add('case', 'pine', band(line, -0.014, 0.014, [CORNICE.z[0] + 0.01, CORNICE.z[1] - 0.01]));
  crown.add(
    'case',
    'oakDark',
    band(line, CORNICE.heightM, 0.022, [CORNICE.z[0] - 0.01, CORNICE.z[1] + 0.02]),
  );
  crown.add(
    'case',
    'oakDark',
    slab(-CASE_HALF_X - 0.05, -CASE_HALF_X + 0.02, leftTop, leftTop + 0.08, backZ, frontZ + 0.08),
  );
  crown.flush(cornice);

  const closed = new Batch(context);
  panelledFront(closed);
  actionCover(closed);
  closed.flush(front);

  new Batch(context)
    .add('case', 'oak', slab(CASE_HALF_X, CASE_HALF_X + PANEL_M, 0, CHEST_TOP_Y, backZ, frontZ))
    .flush(nearSide);

  root.add(fixed, front, nearSide, rightPosts, cornice);
  const anchor = anchorAt(fixed, -CASE_HALF_X, 3.4, frontZ + 0.1);
  const anchors = new Map<PartId, Object3D>([['case', anchor]]);
  return {
    root,
    anchors,
    setState({ view, section }: AssemblyState) {
      front.visible = !view.cutaway;
      nearSide.visible = !view.cutaway;
      rightPosts.visible = !section;
      cornice.visible = !section;
    },
  };
}
