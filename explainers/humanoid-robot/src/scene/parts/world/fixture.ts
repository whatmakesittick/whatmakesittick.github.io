import { CatmullRomCurve3, Group, Object3D, TubeGeometry, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import type { Point } from '../../../ids';
import { FIXTURE } from '../../../model/layout';
import { FINISH } from '../../finishes';
import { materialOf, meshOf } from '../context';
import type { PartContext } from '../context';
import { BEAM, BEAM_TOP, gantry } from './gantry';
import type { Paint } from './gantry';
import { block, merged, ring, rod } from './shapes';

const { postX, postZ, postWidth, hoistCentre, hoistSize, cradleTopY } = FIXTURE;
const HOOK = { top: hoistCentre[1] - hoistSize[1] / 2, block: [0.05, 0.055, 0.045] } as const;
const SPREADER = { y: 2.035, half: 0.19, radius: 0.011 } as const;
const STRAP = { x: 0.17, bottom: 1.725, width: 0.035, thickness: 0.004 } as const;
const ARM = { y: cradleTopY - 0.035, size: [0.05, 0.06] as const, end: 0.215 } as const;
const CLAMP = { size: [0.04, 0.1, 0.12] as const, pad: 0.012 } as const;
const SADDLE = { front: 0.2, radius: 0.014, pad: [0.06, 0.02, 0.11] as const } as const;
const PENDANT = { x: postX + 0.1, bottom: 1.32, box: [0.06, 0.15, 0.05] as const } as const;
const LINK = { radius: 0.009, tube: 0.0025, pitch: 0.013 } as const;
const LABEL_LIFT = 0.02;

function chainRun(paint: Paint, x: number, top: number, bottom: number, z: number): void {
  for (let y = top - LINK.radius, i = 0; y > bottom; y -= LINK.pitch, i += 1) {
    paint.chain.push(ring([x, y, z], LINK.radius, LINK.tube, [0, (i % 2) * (Math.PI / 2), 0]));
  }
}

function rigging(paint: Paint): void {
  const hookY = SPREADER.y + 0.045;
  chainRun(paint, 0, HOOK.top, hookY + HOOK.block[1] / 2, postZ);
  paint.yellow.push(block([...HOOK.block], [0, hookY, postZ], 0.01));
  paint.steel.push(
    ring([0, SPREADER.y + 0.012, postZ], 0.014, 0.004),
    rod([-SPREADER.half, SPREADER.y, postZ], [SPREADER.half, SPREADER.y, postZ], SPREADER.radius),
  );
  [-1, 1].forEach((s) => {
    const x = s * STRAP.x;
    const length = SPREADER.y - STRAP.bottom;
    paint.yellow.push(
      block([STRAP.width, length, STRAP.thickness], [x, STRAP.bottom + length / 2, postZ], 0.0015),
    );
    paint.steel.push(
      ring([x, SPREADER.y, postZ], 0.016, 0.004),
      block([0.05, 0.022, 0.05], [x, STRAP.bottom, postZ], 0.004),
    );
  });
  paint.black.push(rod([0.12, 2.03, postZ], [0.12, 2.13, postZ], 0.038, 16));
}

function saddleCurve(): CatmullRomCurve3 {
  const z = postZ + SADDLE.front;
  const y = ARM.y;
  const points = [
    [-ARM.end, y, postZ + 0.06],
    [-ARM.end + 0.01, y, z - 0.04],
    [-0.13, y - 0.01, z],
    [0, y - 0.015, z + 0.005],
    [0.13, y - 0.01, z],
    [ARM.end - 0.01, y, z - 0.04],
    [ARM.end, y, postZ + 0.06],
  ];
  return new CatmullRomCurve3(points.map(([a, b, c]) => new Vector3(a, b, c)));
}

function cradle(paint: Paint): void {
  const inner = postX - postWidth / 2;
  [-1, 1].forEach((s) => {
    const length = inner - ARM.end;
    paint.steel.push(
      block([0.13, 0.1, 0.13], [s * postX, ARM.y, postZ], 0.006),
      block([length, ARM.size[1], ARM.size[0]], [s * (ARM.end + length / 2), ARM.y, postZ], 0.005),
      block([...CLAMP.size], [s * (ARM.end - CLAMP.size[0] / 2), ARM.y, postZ], 0.005),
    );
    const padX = s * (ARM.end - CLAMP.size[0] - CLAMP.pad / 2);
    paint.black.push(block([CLAMP.pad, 0.08, 0.1], [padX, ARM.y, postZ], 0.004));
    const pivot: Point = [s * (ARM.end - 0.02), ARM.y + 0.05, postZ - 0.02];
    const grip: Point = [s * (ARM.end - 0.02), ARM.y + 0.1, postZ + 0.06];
    paint.steel.push(rod(pivot, grip, 0.006, 8));
    paint.yellow.push(rod(grip, [grip[0], grip[1] + 0.012, grip[2] + 0.045], 0.011, 10));
  });
  const curve = saddleCurve();
  paint.steel.push(new TubeGeometry(curve, 40, SADDLE.radius, 10, false));
  const front = curve.getPoint(0.5);
  const seat = cradleTopY - SADDLE.pad[1];
  paint.steel.push(rod([0, front.y, front.z], [0, seat, postZ + 0.02], 0.012, 10));
  paint.black.push(block([...SADDLE.pad], [0, seat + SADDLE.pad[1] / 2, postZ], 0.008));
}

function pendant(paint: Paint): void {
  const { x, bottom, box } = PENDANT;
  const top = BEAM_TOP - BEAM.height / 2;
  paint.steel.push(block([0.03, 0.03, 0.06], [x, top, postZ], 0.003));
  paint.black.push(rod([x, top, postZ], [x, bottom + box[1] / 2, postZ], 0.005, 6));
  paint.yellow.push(block([...box], [x, bottom, postZ], 0.01));
  [0.04, 0, -0.04].forEach((dy, i) =>
    paint.black.push(
      rod(
        [x, bottom + dy, postZ + box[2] / 2],
        [x, bottom + dy, postZ + box[2] / 2 + 0.006],
        i === 0 ? 0.011 : 0.009,
        12,
      ),
    ),
  );
}

export interface FixtureBuild {
  readonly group: Group;
  readonly label: Object3D;
}

export function buildFixture(context: PartContext): FixtureBuild {
  const paint = gantry(postZ, true);
  rigging(paint);
  cradle(paint);
  pendant(paint);
  const group = new Group();
  const finishes: [keyof Paint, BufferGeometry[], MaterialFinish][] = [
    ['steel', paint.steel, FINISH.fixtureSteel],
    ['orange', paint.orange, FINISH.hoistOrange],
    ['black', paint.black, FINISH.satinBlack],
    ['yellow', paint.yellow, FINISH.safetyYellow],
    ['chain', paint.chain, FINISH.darkSteel],
  ];
  finishes.forEach(([name, parts, finish]) => {
    const mesh = meshOf(context, merged(parts), materialOf(context, 'fixture', finish));
    mesh.name = `fixture-${name}`;
    group.add(mesh);
  });
  const label = new Object3D();
  const [hx, hy, hz] = hoistCentre;
  label.position.set(hx, hy, hz + hoistSize[2] / 2 + LABEL_LIFT);
  group.add(label);
  return { group, label };
}
