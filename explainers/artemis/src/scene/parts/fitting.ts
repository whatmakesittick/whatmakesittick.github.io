import { BufferAttribute, ExtrudeGeometry, Mesh, PlaneGeometry, Shape, TorusGeometry } from 'three';
import type { BufferGeometry, Group } from 'three';
import { FULL_TURN } from '@core/math';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { anchorAt, namedGroup } from '@core/scene/parts';
import type { AssemblyState, PartId, Point } from '../../ids';
import { GROUND_Y, PAD_FOCUS, PIPE } from '../../model/scale';
import { ROCKET } from '../../theme';
import { LAYERS } from '../constants';
import { FINISHES } from '../finishes';
import { edges } from '../geometry/interior';
import { box, joined, lathe, rod, tinted } from '../geometry/solids';
import type { Profile } from '../geometry/solids';
import { axisPoint } from '../pose';
import { CAVITY_VERTEX, FROSTED, cavityFragment, flowLook } from '../shaders/fitting';
import { COVERING, level, shaded, unpicked } from './context';
import type { PartContext, SceneUnit } from './context';
import { Easing } from './easing';
import { Skins } from './skin';

const TURNED = -0.925;
const HALF = { from: -Math.PI / 2, to: Math.PI / 2 } as const;
const BORE = PIPE.radius;
const PLATE = { rocket: -0.36, ground: 0.26, thick: 0.09, tall: 0.6, deep: 0.5 } as const;
const LIP = { rocket: [-0.1, -0.01], ground: [0.05, 0.14], radius: 0.31 } as const;
const RING = { at: 0.02, thick: 0.03, first: 0.152, second: 0.25 } as const;
const PLANE_BACK = 0.004;
const SEAL_S = 0.4;
const SWUNG_M = 0.7;
const TOGETHER_M = 0.001;
const GAS_LAYERS = 6;
const LAYER_STEP = 0.075;
const RIMED = 1;
const BARE = 0;
const CAVITY = PLATE.ground - PLATE.rocket - PLATE.thick;
const MIDDLE = PLATE.ground - CAVITY / 2;
const FAR_END = 3.4;
const ROCKET_END = -1.3;
const TONES = {
  foam: '#c9743a',
  pipe: '#c2c6ca',
  jacket: '#aab0b6',
  rocketPlate: '#dfdcd3',
  groundPlate: '#8d959d',
  wall: '#171a20',
  skirt: '#23262c',
  bolt: '#6f757b',
  purge: '#b98a3e',
  ring: '#e2502c',
} as const;

type Shaped = readonly BufferGeometry[];

function rimed(geometry: BufferGeometry, frost: number): BufferGeometry {
  const { count } = geometry.getAttribute('position');
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(count * 2).fill(frost), 2));
  return geometry;
}

function lying(geometry: BufferGeometry): BufferGeometry {
  return geometry.rotateZ(-Math.PI / 2);
}

interface TubePlan {
  readonly outer: Profile;
  readonly inner: number;
  readonly color: string;
  readonly edge?: string;
  readonly frost?: number;
}

function halfTube({ outer, inner, color, edge = ROCKET.cutEdge, frost = RIMED }: TubePlan): Shaped {
  const sweep = { from: HALF.to, to: HALF.from + FULL_TURN, segments: 56 };
  const bore = outer.map(([along]) => [along, inner] as const);
  const [[low, wide]] = outer;
  const [high, far] = outer[outer.length - 1];
  const caps: readonly Profile[] = [
    [
      [low, inner],
      [low, wide],
    ],
    [
      [high, far],
      [high, inner],
    ],
  ];
  return [
    rimed(tinted(lying(lathe(outer, sweep)), color), frost),
    ...caps.map((cap) => rimed(tinted(lying(lathe(cap, sweep)), color), frost)),
    rimed(tinted(lying(lathe(bore, { ...sweep, inside: true })), color), BARE),
    rimed(lying(edges(outer, bore, HALF, edge)), BARE),
  ];
}

function straight(from: number, to: number, radius: number): Profile {
  return [
    [from, radius],
    [to, radius],
  ];
}

function bellows(from: number, to: number, count: number): Profile {
  return Array.from({ length: count * 2 + 1 }, (_, index) => [
    from + ((to - from) * index) / (count * 2),
    index % 2 ? 0.185 : 0.158,
  ]);
}

function plate(at: number, hole: number, color: string): Shaped {
  const { thick, tall, deep } = PLATE;
  const shape = new Shape();
  shape.moveTo(0, -tall).lineTo(deep, -tall).lineTo(deep, tall).lineTo(0, tall).lineTo(0, hole);
  shape.absarc(0, 0, hole, Math.PI / 2, -Math.PI / 2, true);
  shape.closePath();
  const slab = new ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 28 });
  const { count } = slab.getAttribute('position');
  slab.setIndex(Array.from({ length: count }, (_, index) => index));
  slab.rotateY(Math.PI / 2).translate(at, 0, 0);
  const faces = [1, -1].map((side) =>
    rimed(
      tinted(
        box([at + thick / 2, (side * (tall + hole)) / 2, 0.001], [thick, tall - hole, 0.004]),
        ROCKET.cutEdge,
      ),
      BARE,
    ),
  );
  return [rimed(tinted(slab, color), RIMED), ...faces];
}

function boltsOn(at: number, radius: number, count: number): Shaped {
  return Array.from({ length: count }, (_, index) => {
    const turn = ((index + 0.5) / count) * Math.PI;
    const [y, z] = [Math.cos(turn) * radius, -Math.sin(turn) * radius];
    return rimed(tinted(rod([at, y, z], [at + 0.022, y, z], 0.019, 6), TONES.bolt), RIMED);
  });
}

function rocketGeometry(): BufferGeometry {
  const { rocket, thick, tall, deep } = PLATE;
  const [from, to] = LIP.rocket;
  return joined([
    ...halfTube({ outer: straight(ROCKET_END, from, 0.118), inner: BORE, color: TONES.pipe }),
    ...halfTube({
      outer: [
        [ROCKET_END, 0.4],
        [-1, 0.32],
        [-0.8, 0.22],
        [rocket - 0.04, 0.2],
      ],
      inner: 0.12,
      color: TONES.foam,
      edge: '#dc9156',
      frost: 0.7,
    }),
    ...halfTube({ outer: straight(from, to, LIP.radius), inner: BORE, color: TONES.pipe }),
    ...plate(rocket, 0.119, TONES.rocketPlate),
    ...boltsOn(rocket + thick, 0.41, 7),
    ...boltsOn(rocket + thick, 0.52, 5),
    ...[1, -1].map((side) =>
      rimed(
        tinted(
          box([MIDDLE, side * (tall - 0.025), -deep / 2], [CAVITY + 0.02, 0.03, deep]),
          TONES.skirt,
        ),
        BARE,
      ),
    ),
    rimed(tinted(box([MIDDLE, 0, -deep + 0.01], [CAVITY, 2 * tall, 0.02]), TONES.wall), BARE),
  ]);
}

function groundGeometry(): BufferGeometry {
  const { ground, thick } = PLATE;
  const [from, to] = LIP.ground;
  const outside = ground + thick;
  return joined([
    ...halfTube({ outer: straight(from, FAR_END, 0.116), inner: BORE, color: TONES.pipe }),
    ...halfTube({
      outer: straight(outside, outside + 0.05, 0.24),
      inner: 0.117,
      color: TONES.jacket,
    }),
    ...halfTube({ outer: bellows(outside + 0.05, 0.84, 9), inner: 0.148, color: TONES.jacket }),
    ...halfTube({ outer: straight(0.84, 0.89, 0.21), inner: 0.117, color: TONES.jacket }),
    ...halfTube({
      outer: straight(0.89, FAR_END, 0.165),
      inner: 0.15,
      color: TONES.jacket,
      frost: 0.5,
    }),
    ...halfTube({ outer: straight(from, to, LIP.radius), inner: BORE, color: TONES.pipe }),
    ...plate(ground, 0.117, TONES.groundPlate),
    ...boltsOn(outside, 0.33, 7),
    ...boltsOn(outside, 0.5, 6),
    rimed(tinted(rod([0.18, -0.48, -0.12], [FAR_END, -0.48, -0.12], 0.026, 14), TONES.purge), BARE),
    rimed(
      tinted(rod([outside, -0.48, -0.12], [outside + 0.05, -0.48, -0.12], 0.044, 6), TONES.bolt),
      BARE,
    ),
  ]);
}

function ringGeometry(radius: number): BufferGeometry {
  const { thick } = RING;
  const half = new TorusGeometry(radius, thick, 16, 48, Math.PI);
  half.rotateZ(Math.PI / 2).rotateY(-Math.PI / 2);
  const ends = [1, -1].map((side) =>
    rod([0, side * radius, -0.004], [0, side * radius, PLANE_BACK], thick, 24),
  );
  return joined([half, ...ends].map((part) => rimed(tinted(part, TONES.ring), BARE)));
}

function gasGeometry(): BufferGeometry {
  const { rocket, thick, ground, tall } = PLATE;
  const [from, to] = [rocket + thick, ground];
  return joined(
    Array.from({ length: GAS_LAYERS }, (_, order) => {
      const sheet = new PlaneGeometry(to - from, 2 * tall - 0.1);
      sheet.translate((from + to) / 2, 0, PLANE_BACK + 0.004 - order * LAYER_STEP);
      const { count } = sheet.getAttribute('position');
      return sheet.setAttribute(
        'layer',
        new BufferAttribute(new Float32Array(count).fill(order), 1),
      );
    }).toReversed(),
  );
}

export interface Fitting extends SceneUnit {
  readonly group: Group;
}

export function buildFitting(context: PartContext): Fitting {
  const group = namedGroup('fitting');
  const uCold = level(1);
  const uFlow = level(1);
  const uSecond = level(0);
  const uLeak = level(1);
  const { uTime } = context.air.uniforms;
  const skins = new Skins(context);
  const secondFade = level(0);
  const frosted = { ...FROSTED, uniforms: { uCold } };
  const rocketSide = namedGroup('rocketSide', group);
  const groundSide = namedGroup('groundSide', group);
  const finish = { ...FINISHES.parts, roughness: 0.42, metalness: 0.35 };
  rocketSide.add(skins.mesh('rocketPlate', rocketGeometry(), finish, frosted));
  groundSide.add(skins.mesh('groundPlate', groundGeometry(), finish, frosted));
  const soft = { ...FINISHES.parts, roughness: 0.5, metalness: 0 };
  const first = skins.mesh('seals', ringGeometry(RING.first), soft, frosted);
  const second = new Skins(context, secondFade).mesh(
    'seals',
    ringGeometry(RING.second),
    soft,
    frosted,
  );
  first.position.x = RING.at;
  second.position.x = RING.at;
  groundSide.add(first, second);
  const flowing = new PlaneGeometry(FAR_END - ROCKET_END, 2 * BORE).translate(
    (FAR_END + ROCKET_END) / 2,
    0,
    -PLANE_BACK / 2,
  );
  const flow = skins.mesh(
    'hydrogenPipe',
    flowing,
    { color: '#ffffff', roughness: 0.16 },
    flowLook({ uTime, uFlow }),
  );
  flow.castShadow = false;
  rocketSide.add(flow);
  const gas = unpicked(
    new Mesh(
      context.tracker.track(gasGeometry()),
      shaded(
        context,
        UNDIMMED_GROUP,
        { uSecond, uLeak },
        {
          vertexShader: CAVITY_VERTEX,
          fragmentShader: cavityFragment({
            gap: RING.at,
            firstRing: RING.first,
            secondRing: RING.second,
            lip: LIP.radius,
            halfHeight: PLATE.tall,
          }),
          ...COVERING,
        },
      ),
    ),
  );
  gas.renderOrder = LAYERS.trail;
  rocketSide.add(gas);
  group.rotation.y = TURNED;
  const places: readonly (readonly [PartId, Group, Point])[] = [
    ['hydrogenPipe', rocketSide, [-0.7, 0.05, 0]],
    ['rocketPlate', rocketSide, [PLATE.rocket + 0.05, 0.42, 0]],
    ['seals', groundSide, [RING.at, RING.first, 0]],
    ['groundPlate', groundSide, [PLATE.ground + 0.05, -0.38, 0]],
  ];
  places.forEach(([part, side, at]) => context.anchors.set(part, anchorAt(side, ...at)));
  const seals = new Easing(SEAL_S, context.stillness);
  const show = () => {
    const share = seals.value;
    uSecond.value = share;
    secondFade.value = share;
    second.visible = share > 0;
    const wide = 1 + 0.45 * (1 - share);
    second.scale.set(1, wide, wide);
  };
  let shown = false;
  return {
    group,
    update(deltaSeconds) {
      if (!shown || !seals.advance(deltaSeconds)) return false;
      show();
      return true;
    },
    setState({ view, seal, pad, pose, mass }: AssemblyState) {
      shown = view === 'fitting';
      group.visible = shown;
      if (!shown) return;
      seals.aim(seal === 'two' ? 1 : 0);
      show();
      const [x, y, z] = PIPE.at;
      group.position.set(x, y + pad.groundY - GROUND_Y, z);
      const [, station] = axisPoint(pose, PAD_FOCUS + y);
      rocketSide.position.y = station - group.position.y;
      groundSide.position.x = SWUNG_M * pad.arms;
      const together = pad.arms === 0 && rocketSide.position.y < TOGETHER_M;
      const cold = mass.parts.hydrogen > 0;
      uCold.value = cold ? 1 : 0;
      uFlow.value = together && cold ? 1 : 0;
      uLeak.value = together && cold ? 1 : 0;
      flow.visible = together && cold;
    },
  };
}
