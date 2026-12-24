import { Matrix4, Vector3 } from 'three';
import type { Group } from 'three';
import { FULL_TURN, smoothstep } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { sampleField } from '../../../geometry/repair/folds';
import { straightPath } from '../../../geometry/repair/path';
import { Rig } from '../../../geometry/repair/rig';
import type { CurveLine } from '../../../geometry/repair/rig';
import { asLine, lineBetween } from '../../../geometry/repair/softLine';
import { drum, pipe, spot, turned } from '../../../geometry/repair/solids';
import { tubeGeometry } from '../../../geometry/repair/tube';
import { FLUID_PORTS, LINE, PLUG_PORTS } from '../dimensions';
import { LEVER_PIN, at, cablePlug, coupling, couplingLever } from '../hardware';
import { GATHER_TILE, buildBatch, createBatch } from '../looks';
import type { Parts, RepairKit, Skin } from '../looks';
import { tetherHook } from '../suit/gear';
import { TONE, WARMTH } from '../tones';
import { addJumperBox } from './jumperBox';
import { CABLE_LENGTH, CABLE_ROOTS, HOSE_LENGTH, HOSE_ROOTS } from './places';

export interface BayLines {
  readonly group: Group;
  setHose(line: number, end: Matrix4, lever: number, cap: number): void;
  setPlug(plug: number, end: Matrix4): void;
  setJumperBox(place: Matrix4, size: number): void;
  setTether(index: number, line: CurveLine, isShown: boolean): void;
}

const HOSES = FLUID_PORTS.length;
const PLUGS = PLUG_PORTS.length;
export const TETHERS = 2;
export const TETHER_LENGTH = 1.7;
const BONE = {
  hose: 0,
  lever: HOSES,
  cap: 2 * HOSES,
  plug: 3 * HOSES,
  box: 3 * HOSES + PLUGS,
} as const;
const HOOK = BONE.box + 1;
const BONES = HOOK + TETHERS * 2;
const LACE = { pitch: 0.098, depth: 0.0026, width: 0.006 } as const;
const BOOT = { length: 0.13, flare: 1.22, start: 0.1 } as const;
const COUPLING_END = 0.105;
const PLUG_END = 0.07;
const CABLE_RADIUS = 0.0072;
const TETHER_RADIUS = 0.0055;
const DRIFT = 0.0012;

function lagging(kit: RepairKit, length: number, radius: number, seed: number) {
  const thin = radius / 0.036;
  const tie = (distance: number) => {
    const phase = distance / (LACE.pitch * Math.max(thin, 0.6)) + seed * 0.31;
    return Math.abs(phase - Math.round(phase)) * LACE.pitch;
  };
  const straight = tubeGeometry({
    path: straightPath(length),
    rows: Math.round((length / 0.0055) * kit.detail),
    cols: Math.round(28 * kit.detail),
    tile: GATHER_TILE / 1.6,
    radius: (distance) => {
      const end = Math.min(length - distance, distance + 0.03);
      const boot = 1 - smoothstep(end, BOOT.start, BOOT.length + 0.03);
      const mouth = 1 - smoothstep(end, 0, 0.012);
      return radius * (1 + (BOOT.flare - 1) * boot) - mouth * radius * 0.12;
    },
    height: (distance, angle) => {
      const nearTie = 1 - smoothstep(tie(distance), 0, 0.02);
      const spiral =
        Math.abs(Math.sin((distance / 0.05 + angle / FULL_TURN + seed) * Math.PI)) ** 6;
      const cloth = sampleField(
        kit.gathers,
        angle / FULL_TURN + seed * 0.3,
        distance * 5 + seed * 0.4,
      );
      return thin * (cloth * 0.8 - nearTie * LACE.depth - spiral * 0.0014);
    },
    shade: (distance) => (tie(distance) < LACE.width / 2 ? [0.52, 0.47, 0.4] : [1, 1, 1]),
  });
  return asLine(straight, length);
}

function thinLine(length: number, radius: number, rows: number, cols: number) {
  const straight = tubeGeometry({
    path: straightPath(length),
    rows,
    cols,
    tile: 0.05,
    radius: () => radius,
    height: (distance) => DRIFT * Math.sin(distance * 40) * (radius < CABLE_RADIUS ? 1 : 0),
  });
  return asLine(straight, length);
}

function addCap(parts: Parts, bore: number): void {
  const r = bore * 0.5 + 0.014;
  parts.add(
    'metal',
    turned(
      [
        [-0.03, 0],
        [-0.03, r * 1.36],
        [-0.026, r * 1.44],
        [-0.004, r * 1.44],
        [0, r * 1.3],
      ],
      28,
    ),
    TONE.gold,
  );
  parts.add('metal', drum(r * 0.5, 0.012, 8), TONE.dark, spot([0, -0.04, 0]));
  const lanyard = pipe(
    [
      [r * 1.4, -0.015, 0],
      [r * 2, 0.02, 0.012],
      [r * 1.9, 0.07, 0.008],
      [r * 1.2, 0.1, 0],
    ],
    0.0016,
    5,
  );
  parts.add('metal', lanyard, TONE.steel);
}

const TINT = { even: '#c9c4b4', odd: '#55524c' } as const;

export function* createBayLines(kit: RepairKit, skin: Omit<Skin, 'rig'>): Steps<BayLines> {
  const rig = new Rig({ bones: BONES, limbs: 0, curves: HOSES + PLUGS + TETHERS });
  const parts = createBatch(rig).warm(WARMTH.hose);
  const origin = spot([0, 0, 0]);
  for (let line = 0; line < HOSES; line += 1) {
    const { bore } = FLUID_PORTS[line];
    coupling(parts.on(BONE.hose + line), origin, bore);
    couplingLever(parts.on(BONE.lever + line), bore);
    addCap(parts.on(BONE.cap + line), bore);
    const cloth = lagging(kit, HOSE_LENGTH, bore / 2 + LINE.lagging, line);
    parts.on(rig.curve(line)).add('cloth', cloth, TONE.hoseCloth);
    yield;
  }
  parts.warm(WARMTH.structure);
  for (let plug = 0; plug < PLUGS; plug += 1) {
    cablePlug(parts.on(BONE.plug + plug), origin);
    parts
      .on(rig.curve(HOSES + plug))
      .add('rubber', thinLine(CABLE_LENGTH, CABLE_RADIUS, 30, 8), plug % 2 ? TINT.even : TINT.odd);
  }
  yield;
  addJumperBox(kit, parts.on(BONE.box).warm(WARMTH.hose));
  parts.warm(WARMTH.suit);
  for (let index = 0; index < TETHERS; index += 1) {
    parts
      .on(rig.curve(HOSES + PLUGS + index))
      .add('cloth', thinLine(TETHER_LENGTH, TETHER_RADIUS, 60, 6), TONE.suitTrim);
    [0, 1].forEach((end) => tetherHook(parts.on(HOOK + index * 2 + end), origin));
  }
  yield;
  const group = buildBatch(kit, parts, 'bay-lines', { ...skin, rig });

  const tailOf = (end: Matrix4, reach: number) => at(end, [0, reach, 0]);
  return {
    group,
    setHose(line, end, lever, cap) {
      rig.setBone(BONE.hose + line, end);
      rig.setBone(BONE.lever + line, at(end, [0, LEVER_PIN, 0], lever));
      if (cap > 0) rig.setBone(BONE.cap + line, end.clone().scale(new Vector3().setScalar(cap)));
      else rig.hideBone(BONE.cap + line, end);
      rig.setCurve(line, lineBetween(HOSE_ROOTS[line], tailOf(end, COUPLING_END), HOSE_LENGTH));
    },
    setPlug(plug, end) {
      rig.setBone(BONE.plug + plug, end);
      rig.setCurve(
        HOSES + plug,
        lineBetween(CABLE_ROOTS[plug], tailOf(end, PLUG_END), CABLE_LENGTH),
      );
    },
    setJumperBox(place, size) {
      if (size > 0) rig.setBone(BONE.box, place.clone().scale(new Vector3().setScalar(size)));
      else rig.hideBone(BONE.box, place);
    },
    setTether(index, line, isShown) {
      const curve = HOSES + PLUGS + index;
      const ends = [line.from, line.to].map((point) => new Matrix4().setPosition(point));
      ends.forEach((end, i) => {
        const hook = HOOK + index * 2 + i;
        if (isShown) rig.setBone(hook, end);
        else rig.hideBone(hook, end);
      });
      if (isShown) rig.setCurve(curve, line);
      else rig.hideCurve(curve, line.from);
    },
  };
}
