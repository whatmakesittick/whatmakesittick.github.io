import { Group, Matrix4, Object3D, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { HEAD } from '../../../model/layout';
import { FINISH } from '../../finishes';
import { instancedOf, materialOf, merged } from '../context';
import type { PartContext } from '../context';
import { meshOf } from '@core/scene/meshes';
import type { Steps } from '@core/scene/pacing';
import { SHIELD_FINISH } from './finishes';
import { armDetails, growLumps, lumpGeometry, lumps } from './details';
import { ARMS, armAngle, armHalf, headStructure } from './head';
import { mudded } from './mud';
import type { MudUniforms } from './mud';
import { Z_AXIS, block, flat, lathe, radialFrame, tint } from './solids';

const SCRAPER = { size: [0.22, 0.14, 0.34], tip: [0.24, 0.05, 0.07], radius: 0.025 } as const;
const MAIN_SPAN = [1.95, 6.65] as const;
const AUX_SPAN = [2.6, 6.5] as const;
const DISC = { radius: 0.215, steps: 11, span: [1.9, 6.7] } as const;
const GAUGE = { r: 7.48, z: -0.52, tilt: 0.9 } as const;
const COPY = { r: 7.42, z: -0.85, arms: [0, 6] } as const;
const SIDE_GAP = 0.09;
const DISC_EDGE = 0.17;
const LUMP_STEP = 0.02;

function scraperGeometry(): BufferGeometry {
  const [x, y, z] = SCRAPER.size;
  const body = block(x, y, z, SCRAPER.radius).translate(0, 0, -z / 2 - 0.03);
  const [tx, ty, tz] = SCRAPER.tip;
  const tip = block(tx, ty, tz, 0.012).translate(0, y / 2 - ty / 2, -tz / 2);
  return merged([tint(body, flat(0.62, 1, 0.66)), tint(tip, flat(0.42, 1, 0.1))]);
}

function discGeometry(): BufferGeometry {
  const edge = (p: Vector3) => Math.hypot(p.y, p.z) > DISC_EDGE;
  const ring = lathe(
    [
      [0.09, -0.08],
      [0.16, -0.08],
      [DISC.radius, 0],
      [0.16, 0.08],
      [0.09, 0.08],
      [0.09, -0.08],
    ],
    DISC.steps,
  ).rotateY(Math.PI / 2);
  return tint(ring, (p) => (edge(p) ? [1.15, 1, 0] : [0.55, 1, 0.7]));
}

function scraperFrame(angle: number, r: number, side: number, offset: number): Matrix4 {
  const radial = new Vector3(Math.cos(angle), Math.sin(angle), 0).multiplyScalar(side);
  const along = new Vector3(-Math.sin(angle), Math.cos(angle), 0).multiplyScalar(side);
  const at = radial
    .clone()
    .multiplyScalar(r * side)
    .addScaledVector(along, offset);
  return new Matrix4().makeBasis(radial, along, Z_AXIS).setPosition(at);
}

function spread(count: number, [from, to]: readonly [number, number]): number[] {
  return Array.from({ length: count }, (_, k) => from + ((to - from) * k) / (count - 1));
}

function scraperFrames(): Matrix4[] {
  const perMain = HEAD.tools.mainScrapers / HEAD.mainArms / 2;
  const perAux = HEAD.tools.auxiliaryScrapers / HEAD.auxiliaryArms / 2;
  const frames = Array.from({ length: ARMS }, (_, arm) =>
    [1, -1].flatMap((side) =>
      spread(arm % 2 === 0 ? perMain : perAux, arm % 2 === 0 ? MAIN_SPAN : AUX_SPAN).map((r) =>
        scraperFrame(armAngle(arm), r, side, armHalf(arm) + SIDE_GAP),
      ),
    ),
  ).flat();
  const copies = COPY.arms.map((arm) => {
    const angle = armAngle(arm);
    const radial = new Vector3(Math.cos(angle), Math.sin(angle), 0);
    const along = new Vector3(-Math.sin(angle), Math.cos(angle), 0);
    const down = Z_AXIS.clone().negate();
    return new Matrix4()
      .makeBasis(down, along, radial)
      .setPosition(radial.multiplyScalar(COPY.r).setZ(COPY.z));
  });
  return [...frames, ...copies];
}

function discFrames(): Matrix4[] {
  const total = HEAD.tools.frontDiscs;
  const even = Math.floor(total / ARMS) * ARMS;
  return spread(total, DISC.span).map((r, track) => {
    const arm = track < even ? track % ARMS : (track - even) * 2;
    return radialFrame(armAngle(arm), r, -DISC.radius);
  });
}

function gaugeFrames(): Matrix4[] {
  return Array.from({ length: HEAD.tools.gaugeDiscs }, (_, i) =>
    radialFrame(armAngle(i), GAUGE.r, GAUGE.z, GAUGE.tilt),
  );
}

function instances(
  context: PartContext,
  geometry: BufferGeometry,
  frames: readonly Matrix4[],
  mud: MudUniforms,
) {
  const material = mudded(
    materialOf(context, 'cutters', SHIELD_FINISH.tool),
    mud,
    FINISH.toolSteel.color,
  );
  const mesh = instancedOf(context, geometry, material, frames.length);
  frames.forEach((frame, i) => mesh.setMatrixAt(i, frame));
  mesh.computeBoundingSphere();
  return mesh;
}

export interface Cutterhead {
  readonly spin: Group;
  setMud(mud: number): void;
  readonly root: Group;
  readonly anchors: { cutterhead: Object3D; cutters: Object3D };
}

export function* buildCutterhead(context: PartContext, mud: MudUniforms): Steps<Cutterhead> {
  const discs = discFrames();
  const gauges = gaugeFrames();
  const paint = mudded(
    materialOf(context, 'cutterhead', FINISH.headPaint),
    mud,
    FINISH.headPaint.color,
    'head',
  );
  const clinging = lumps();
  const lumpMesh = instancedOf(context, lumpGeometry(), paint, clinging.length);
  const structure = yield* headStructure(discs, gauges);
  yield;
  const details = yield* armDetails();
  yield;
  const body = meshOf(context, merged([...structure, ...details]), paint);
  yield;
  const spin = new Group();
  spin.add(
    body,
    lumpMesh,
    instances(context, scraperGeometry(), scraperFrames(), mud),
    instances(context, discGeometry(), [...discs, ...gauges], mud),
  );
  const cutterhead = new Object3D();
  cutterhead.position.set(-3.2, 4.4, -0.3);
  const cutters = new Object3D();
  cutters.position.set(-5.6, -3.2, 0);
  const root = new Group();
  root.name = 'cutterhead';
  root.add(spin, cutterhead, cutters);
  let grown = -1;
  const setMud = (mud: number) => {
    const step = Math.round(mud / LUMP_STEP);
    if (step === grown) return;
    grown = step;
    growLumps(lumpMesh, clinging, step * LUMP_STEP);
    lumpMesh.computeBoundingSphere();
  };
  return { spin, root, setMud, anchors: { cutterhead, cutters } };
}
