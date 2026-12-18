import { CapsuleGeometry, Group } from 'three';
import type { BufferGeometry } from 'three';
import type { PartContext } from '../context';
import { SZR, VMR_SITE, szrZ } from './geography';
import { merge, post } from './kit';
import { finish } from './props';
import { beam } from './vmr';

const VIADUCT = { height: 10, depth: 1.6, width: 7, span: 64, pillar: 1 } as const;
const SHELL = { radius: 8, length: 70, flatten: 0.55 } as const;
const AIRPORT_LINE = { from: -2600, to: 1500, z: -240 } as const;
const LINE_END_X = 9600;
const STATIONS_X = [-260, SZR.startX + 300, VMR_SITE.x + 30] as const;

function lineZ(x: number): number {
  return x < SZR.startX - 400 ? AIRPORT_LINE.z : szrZ(x);
}

function viaduct(from: number, to: number): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const top = VIADUCT.height + VIADUCT.depth;
  for (let x = from; x < to; x += VIADUCT.span) {
    const next = Math.min(x + VIADUCT.span, to);
    parts.push(
      beam(
        [x, top - VIADUCT.depth / 2, lineZ(x)],
        [next, top - VIADUCT.depth / 2, lineZ(next)],
        VIADUCT.depth,
        VIADUCT.width,
      ),
    );
    parts.push(post([x, 0, lineZ(x)], VIADUCT.height, VIADUCT.pillar));
  }
  return parts;
}

function shell(x: number): BufferGeometry {
  const z = lineZ(x);
  const heading = Math.atan2(lineZ(x + 10) - z, 10);
  return new CapsuleGeometry(SHELL.radius, SHELL.length, 4, 14)
    .rotateZ(Math.PI / 2)
    .scale(1, SHELL.flatten, 1)
    .rotateY(-heading)
    .translate(x, VIADUCT.height + VIADUCT.depth, z);
}

export function buildMetro(context: PartContext): Group {
  const group = new Group();
  group.name = 'metro';
  const parts = [
    ...viaduct(AIRPORT_LINE.from, AIRPORT_LINE.to),
    ...viaduct(SZR.startX - 400, LINE_END_X),
  ];
  group.add(merge(context, parts, finish(context, 'concrete'), 'viaduct'));
  group.add(merge(context, STATIONS_X.map(shell), finish(context, 'gold'), 'stations'));
  return group;
}
