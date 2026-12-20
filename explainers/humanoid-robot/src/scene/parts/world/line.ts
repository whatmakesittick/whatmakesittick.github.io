import { Color, Group, InstancedMesh, Matrix4, SphereGeometry } from 'three';
import type { BufferGeometry } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import type { Point } from '../../../ids';
import { FIXTURE, UNFINISHED_LIFT_M } from '../../../model/layout';
import { PELVIS_HEIGHT_M } from '../../../model/skeleton';
import { FINISH } from '../../finishes';
import { materialOf, WORLD_GROUP } from '../context';
import type { PartContext } from '../context';
import { ARM, SADDLE, SPREADER, STRAP } from './fixture';
import { crossbar, emptyPaint, hoist, plate, post } from './gantry';
import type { Paint } from './gantry';
import { STATIONS } from './hall';
import type { Station, StationKind } from './hall';
import { block, filled, merged, rod } from './shapes';

const { postX, postWidth, hoistCentre, hoistSize } = FIXTURE;
const TINTED: MaterialFinish = { ...FINISH.fixtureSteel, color: '#ffffff', vertexColors: true };
const TONES: Readonly<Record<keyof Paint, MaterialFinish>> = {
  steel: FINISH.fixtureSteel,
  orange: FINISH.hoistOrange,
  black: FINISH.satinBlack,
  yellow: FINISH.safetyYellow,
  chain: FINISH.darkSteel,
};
const HANG = UNFINISHED_LIFT_M;
const PELVIS_Y = PELVIS_HEIGHT_M + HANG;
const SHOULDER = { x: 0.225, y: 1.655 } as const;
const HIP_X = 0.09;
const JOINTS = { elbow: 1.38, wrist: 1.124, knee: 0.757, ankle: 0.375 } as const;
const HEAD = { y: 1.87, radius: 0.076, stretch: 1.4 } as const;

function tinted(paint: Paint): BufferGeometry {
  const names = Object.keys(TONES) as (keyof Paint)[];
  return merged(
    names.flatMap((name) => {
      const tone = new Color(TONES[name].color).toArray();
      return paint[name].map((part) => filled(part, 'color', tone));
    }),
  );
}

function frame(): BufferGeometry {
  const paint = emptyPaint();
  [-postX, postX].forEach((x) => post(paint, x, 0, false));
  crossbar(paint, 0);
  plate(paint, 0, false);
  return tinted(paint);
}

function rig(): BufferGeometry {
  const paint = emptyPaint();
  hoist(paint, 0, false);
  const hook = SPREADER.y + 0.045;
  paint.chain.push(rod([0, hoistCentre[1] - hoistSize[1] / 2, 0], [0, hook, 0], 0.008, 6));
  paint.yellow.push(block([0.05, 0.055, 0.045], [0, hook, 0], 0));
  paint.steel.push(rod([-SPREADER.half, SPREADER.y, 0], [SPREADER.half, SPREADER.y, 0], 0.012, 6));
  const inner = postX - postWidth / 2;
  [-1, 1].forEach((s) => {
    const length = SPREADER.y - STRAP.bottom;
    paint.yellow.push(
      block([0.035, length, 0.006], [s * STRAP.x, STRAP.bottom + length / 2, 0], 0),
    );
    paint.steel.push(
      block([inner - ARM.end, 0.06, 0.05], [s * (inner + ARM.end) * 0.5, ARM.y, 0], 0),
      rod([s * ARM.end, ARM.y, 0], [s * ARM.end, ARM.y, SADDLE.front], 0.014, 6),
    );
  });
  paint.steel.push(rod([-ARM.end, ARM.y, SADDLE.front], [ARM.end, ARM.y, SADDLE.front], 0.014, 6));
  return tinted(paint);
}

function figure(): BufferGeometry {
  const paint = emptyPaint();
  const head = new SphereGeometry(HEAD.radius, 12, 8);
  head.scale(1, HEAD.stretch, 1.15);
  head.translate(0, HEAD.y, 0);
  paint.black.push(head, block([0.26, 0.12, 0.15], [0, PELVIS_Y + 0.02, 0], 0));
  paint.steel.push(
    rod([0, 1.72, 0], [0, 1.8, 0], 0.03, 7),
    block([0.34, 0.38, 0.17], [0, 1.47, 0], 0),
  );
  [-1, 1].forEach((s) => {
    const [sx, hx] = [s * SHOULDER.x, s * HIP_X];
    const elbow: Point = [sx * 1.04, JOINTS.elbow, 0];
    const knee: Point = [hx, JOINTS.knee, 0];
    paint.steel.push(
      rod([sx, SHOULDER.y, 0], elbow, 0.036, 7),
      rod(elbow, [sx, JOINTS.wrist, 0.02], 0.03, 7),
      rod([hx, PELVIS_Y - 0.04, 0], knee, 0.05, 7),
      rod(knee, [hx, JOINTS.ankle, 0], 0.04, 7),
    );
    paint.black.push(
      block([0.04, 0.1, 0.07], [sx, JOINTS.wrist - 0.05, 0.02], 0),
      block([0.095, 0.07, 0.24], [hx, HANG + 0.07, 0.04], 0),
    );
  });
  return tinted(paint);
}

function placed(
  context: PartContext,
  geometry: BufferGeometry,
  stations: readonly Station[],
): InstancedMesh {
  const material = materialOf(context, WORLD_GROUP, TINTED);
  const mesh = new InstancedMesh(context.tracker.track(geometry), material, stations.length);
  const place = new Matrix4();
  stations.forEach(({ x, z }, i) => mesh.setMatrixAt(i, place.makeTranslation(x, 0, z)));
  mesh.computeBoundingSphere();
  return mesh;
}

function only(...kinds: StationKind[]): Station[] {
  return STATIONS.filter(({ kind }) => kinds.includes(kind));
}

export function buildLine(context: PartContext): Group {
  const group = new Group();
  group.name = 'line';
  group.add(
    placed(context, frame(), STATIONS),
    placed(context, rig(), only('rigged', 'occupied')),
    placed(context, figure(), only('occupied')),
  );
  return group;
}
