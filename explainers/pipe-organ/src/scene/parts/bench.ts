import { BoxGeometry, CylinderGeometry, PlaneGeometry, Sprite, SpriteMaterial } from 'three';
import type { BufferGeometry, Group, Mesh, Object3D } from 'three';
import { anchorAt } from '@core/scene/parts';
import { STRUCTURE_GROUP } from '@core/scene/materials';
import { registered, meshOf } from '@core/scene/meshes';
import { PIPE_STOP_IDS } from '../../ids';
import type { AssemblyState, PartId, PipeStopId } from '../../ids';
import { BENCH } from '../../model/layout';
import { noteHz, pipeSize, principalDiameter } from '../../model/scale';
import { STOP_FAMILY } from '../../model/stops';
import { THEME } from '../../theme';
import type { FinishName } from '../finishes';
import { REED_THROAT, TOE_RADIUS, stopperGeometry } from '../geometry/pipes';
import { merged, prism, slab } from '../geometry/solids';
import type { Point } from '../geometry/solids';
import { Batch, materialOf, namedGroup } from './context';
import type { MaterialGroup, PartContext, SceneUnit } from './context';
import { GLOW_BLENDING, standingWave } from './shaders';
import type { WaveMaterial } from './shaders';

const WALL = 0.09;
const CUT_M = 0.004;
const CUT_UP = 0.5;
const TABLE = { x: [3.0, 4.1] as const, z: [0.2, 0.62] as const, top: 0.05, leg: 0.05 };
const MIN_BOOT_M = 0.06;
const WIDEN = 1.8;
const BOOT_SHARE = 0.62;
const TONGUE_SEGMENTS = 18;
const TONGUE_RATE = 12;

type Place = (mesh: Mesh, size: Size) => void;

interface Size {
  d: number;
  foot: number;
  length: number;
  boot: number;
}

interface BenchPipe {
  root: Group;
  wave: Mesh;
  look: WaveMaterial;
  resize(size: Size): void;
}

const HALF = [Math.PI / 2, Math.PI] as const;

function halfTube(top: number, bottom: number): BufferGeometry {
  return new CylinderGeometry(top, bottom, 1, 28, 1, true, ...HALF).translate(0, 0.5, 0);
}

function halfDisc(): BufferGeometry {
  return new CylinderGeometry(0.5, 0.5, 1, 28, 1, false, ...HALF).translate(0, 0.5, 0);
}

function edge(points: readonly Point[]): BufferGeometry {
  return prism(points, -CUT_M, 0);
}

function edgePair(bottom: number, top: number, wall: number): BufferGeometry {
  return merged(
    [-1, 1].map((side) =>
      edge([
        [side * bottom, 0],
        [side * top, 1],
        [side * (top - wall), 1],
        [side * (bottom - wall * (bottom / top)), 0],
      ]),
    ),
  );
}

class Assembled {
  readonly root: Group;
  private readonly context: PartContext;
  private readonly places: [Mesh, Place][] = [];

  constructor(context: PartContext, name: string) {
    this.context = context;
    this.root = namedGroup(name);
  }

  add(group: MaterialGroup, finish: FinishName, geometry: BufferGeometry, place: Place): Mesh {
    const mesh = meshOf(this.context, geometry, materialOf(this.context, group, finish));
    this.places.push([mesh, place]);
    this.root.add(mesh);
    return mesh;
  }

  resize(size: Size): void {
    this.places.forEach(([mesh, place]) => place(mesh, size));
  }
}

const footAt: Place = (mesh, { d, foot }) => mesh.scale.set(d, foot, d);
const footEdge: Place = (mesh, { d, foot }) => mesh.scale.set(d, foot, 1);
const bodyAt: Place = (mesh, { d, foot, length }) => {
  mesh.position.y = foot;
  mesh.scale.set(d, length, d);
};
const leftWall: Place = (mesh, { d, foot, length }) => {
  mesh.position.set((-d / 2) * (1 - WALL / 2), foot, -CUT_M / 2);
  mesh.scale.set((d * WALL) / 2 + CUT_M, length, CUT_M);
};
const rightWall: Place = (mesh, { d, foot, length }) => {
  const cut = Math.min(d * CUT_UP, length * 0.3);
  mesh.position.set((d / 2) * (1 - WALL / 2), foot + cut, -CUT_M / 2);
  mesh.scale.set((d * WALL) / 2 + CUT_M, length - cut, CUT_M);
};
const atMouth: Place = (mesh, { d, foot }) => {
  mesh.position.set(0, foot, 0);
  mesh.scale.set(d, d, 1);
};
const upright = () => new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);

function mouthPieces(parts: Assembled, group: MaterialGroup): void {
  parts.add(
    group,
    'cutSlider',
    edge([
      [-0.5, -0.1],
      [0.26, -0.1],
      [0.34, 0.02],
      [-0.5, 0.02],
    ]),
    atMouth,
  );
  parts.add(
    group,
    'cutSlider',
    edge([
      [0.43, CUT_UP],
      [0.52, CUT_UP + 0.28],
      [0.45, CUT_UP + 0.28],
      [0.4, CUT_UP + 0.04],
    ]),
    atMouth,
  );
  parts.add(
    group,
    'cutMetal',
    edge([
      [0.4, -0.35],
      [0.4, 0.02],
      [0.46, 0.02],
      [0.5, -0.1],
    ]),
    atMouth,
  );
}

function waveIn(context: PartContext, root: Group, group: PartId, geometry: BufferGeometry) {
  const look = registered(context, group, standingWave());
  const wave = meshOf(context, geometry, look);
  wave.renderOrder = 2;
  root.add(wave);
  return { wave, look };
}

function openPipe(context: PartContext): BenchPipe {
  const parts = new Assembled(context, 'openPipe');
  parts.add('openPipe', 'facade', halfTube(0.5, TOE_RADIUS), footAt);
  parts.add('openPipe', 'cutMetal', edgePair(TOE_RADIUS, 0.5, WALL / 2), footEdge);
  parts.add('openPipe', 'facade', halfTube(0.5, 0.5), bodyAt);
  parts.add('openPipe', 'cutMetal', upright(), leftWall);
  parts.add('openPipe', 'cutMetal', upright(), rightWall);
  mouthPieces(parts, 'openPipe');
  const { wave, look } = waveIn(
    context,
    parts.root,
    'openPipe',
    new PlaneGeometry(1, 1).translate(0, 0.5, 0),
  );
  return {
    root: parts.root,
    wave,
    look,
    resize(size) {
      parts.resize(size);
      wave.position.set(0, size.foot, -size.d * 0.12);
      wave.scale.set(size.d * (1 - WALL), size.length, 1);
    },
  };
}

function stoppedPipe(context: PartContext, stopper: Assembled): BenchPipe {
  const parts = new Assembled(context, 'stoppedPipe');
  parts.add('stoppedPipe', 'spotted', halfTube(0.4, TOE_RADIUS), footAt);
  parts.add('stoppedPipe', 'cutMetal', edgePair(TOE_RADIUS, 0.4, WALL / 2), footEdge);
  parts.add(
    'stoppedPipe',
    'pine',
    slab(-0.5, 0.5, 0, 1.0, -0.5, -0.38),
    (mesh, { d, foot, length }) => {
      mesh.position.y = foot - d * 0.1;
      mesh.scale.set(d, length + d * 0.55, d);
    },
  );
  const side = (sign: 1 | -1) =>
    slab(sign === 1 ? 0.4 : -0.5, sign === 1 ? 0.5 : -0.4, 0, 1, -0.38, 0);
  parts.add('stoppedPipe', 'pine', side(-1), (mesh, { d, foot, length }) => {
    mesh.position.y = foot - d * 0.1;
    mesh.scale.set(d, length + d * 0.55, d);
  });
  parts.add('stoppedPipe', 'pine', side(1), (mesh, { d, foot, length }) => {
    const cut = Math.min(d * CUT_UP, length * 0.3);
    mesh.position.y = foot + cut;
    mesh.scale.set(d, length - cut + d * 0.45, d);
  });
  mouthPieces(parts, 'stoppedPipe');
  stopper.add('stopper', 'oakDark', stopperGeometry(), (mesh, { d, foot, length }) => {
    mesh.position.set(0, foot + length, -d * 0.02);
    mesh.scale.set(d, d * 0.85, d * 0.7);
  });
  stopper.add(
    'stopper',
    'leather',
    slab(-0.41, 0.41, 0, 0.07, -0.38, 0.01),
    (mesh, { d, foot, length }) => {
      mesh.position.set(0, foot + length, -d * 0.02);
      mesh.scale.set(d, d, d);
    },
  );
  parts.root.add(stopper.root);
  const { wave, look } = waveIn(
    context,
    parts.root,
    'stoppedPipe',
    new PlaneGeometry(1, 1).translate(0, 0.5, 0),
  );
  look.uniforms.uStopped.value = 1;
  return {
    root: parts.root,
    wave,
    look,
    resize(size) {
      parts.resize(size);
      stopper.resize(size);
      wave.position.set(0, size.foot, -size.d * 0.18);
      wave.scale.set(size.d * 0.8, size.length, 1);
    },
  };
}

interface Reed extends BenchPipe {
  swing(seconds: number, level: number): void;
}

function reedPipe(context: PartContext): Reed {
  const parts = new Assembled(context, 'reedPipe');
  const bootWidth = (size: Size) => size.boot * 2;
  const sized =
    (from: number, to: number): Place =>
    (mesh, size) => {
      mesh.position.y = size.foot * from;
      mesh.scale.set(bootWidth(size), size.foot * (to - from), bootWidth(size));
    };
  parts.add('reedPipe', 'reedBoot', halfTube(0.5, 0.17), sized(0, 0.24));
  parts.add('reedPipe', 'reedBoot', halfTube(0.5, 0.5), sized(0.24, 1));
  parts.add('reedPipe', 'cutMetal', edgePair(0.17, 0.5, 0.035), (mesh, size) => {
    mesh.scale.set(bootWidth(size), size.foot * 0.24, 1);
  });
  [-1, 1].forEach((side) =>
    parts.add('reedPipe', 'cutMetal', upright(), (mesh, size) => {
      mesh.position.set(side * size.boot * 0.96, size.foot * 0.24, -CUT_M / 2);
      mesh.scale.set(size.boot * 0.08, size.foot * 0.62, CUT_M);
    }),
  );
  parts.add('reedPipe', 'brass', halfDisc(), sized(0.86, 1));
  parts.add(
    'shallot',
    'brassDouble',
    new CylinderGeometry(1, 1, 1, 18, 1, true, Math.PI, Math.PI).translate(0, 0.5, 0),
    (mesh, size) => {
      mesh.position.set(-size.boot * 0.08, size.foot * 0.3, 0);
      mesh.scale.set(size.boot * 0.26, size.foot * 0.56, size.boot * 0.26);
    },
  );
  parts.add('shallot', 'duct', upright(), (mesh, size) => {
    mesh.position.set(-size.boot * 0.09, size.foot * 0.34, -CUT_M);
    mesh.scale.set(size.boot * 0.15, size.foot * 0.48, CUT_M);
  });
  parts.add('shallot', 'cutSlider', upright(), (mesh, size) => {
    mesh.position.set(-size.boot * 0.32, size.foot * 0.28, -CUT_M / 2);
    mesh.scale.set(size.boot * 0.52, size.foot * 0.025, CUT_M * 2);
  });
  parts.add('tongue', 'oakDark', upright(), (mesh, size) => {
    mesh.position.set(size.boot * 0.1, size.foot * 0.8, 0);
    mesh.scale.set(size.boot * 0.14, size.foot * 0.06, size.boot * 0.4);
  });
  const tongue = parts.add(
    'tongue',
    'accent',
    new BoxGeometry(1, 1, 1, 1, TONGUE_SEGMENTS, 1),
    () => {},
  );
  const base = Float32Array.from(tongue.geometry.getAttribute('position').array);
  const wire = () => new CylinderGeometry(1, 1, 1, 8).translate(0, 0.5, 0);
  const radius = (size: Size) => Math.max(0.0022, size.boot * 0.045);
  parts.add('tuningWire', 'steel', wire(), (mesh, size) => {
    mesh.position.set(size.boot * 0.34, size.foot * 0.55, 0);
    mesh.scale.set(radius(size), size.foot * 0.45 + size.boot * 1.1, radius(size));
  });
  parts.add('tuningWire', 'steel', wire(), (mesh, size) => {
    mesh.position.set(size.boot * 0.35, size.foot * 0.55, 0);
    mesh.rotation.z = Math.PI / 2;
    mesh.scale.set(radius(size), size.boot * 0.28, radius(size));
  });
  parts.add('tuningWire', 'steel', wire(), (mesh, size) => {
    mesh.position.set(size.boot * 0.34, size.foot + size.boot * 1.1, 0);
    mesh.rotation.z = -Math.PI / 2;
    mesh.scale.set(radius(size), size.boot * 0.3, radius(size));
  });
  parts.add('reedPipe', 'reedMetal', halfTube(0.5, REED_THROAT), bodyAt);
  parts.add(
    'reedPipe',
    'cutMetal',
    edgePair(REED_THROAT, 0.5, WALL / 3),
    (mesh, { d, foot, length }) => {
      mesh.position.y = foot;
      mesh.scale.set(d, length, 1);
    },
  );
  const trapezoid = new PlaneGeometry(1, 1, 1, 12).translate(0, 0.5, 0);
  const position = trapezoid.getAttribute('position');
  for (let index = 0; index < position.count; index += 1) {
    const share = REED_THROAT * 2 + (1 - REED_THROAT * 2) * position.getY(index);
    position.setX(index, position.getX(index) * share);
  }
  const { wave, look } = waveIn(context, parts.root, 'reedPipe', trapezoid);
  const pulseLook = registered(
    context,
    'tongue',
    new SpriteMaterial({
      map: context.textures.glow,
      color: THEME.air,
      transparent: true,
      depthWrite: false,
      blending: GLOW_BLENDING,
      opacity: 0,
    }),
  );
  const pulse = new Sprite(pulseLook);
  parts.root.add(pulse);
  let size: Size = { d: 0.1, foot: 0.3, length: 1, boot: MIN_BOOT_M };

  const bend = (gap: number) => {
    const attribute = tongue.geometry.getAttribute('position');
    const [top, reach] = [size.foot * 0.82, size.foot * 0.5];
    for (let index = 0; index < attribute.count; index += 1) {
      const share = 0.5 - base[index * 3 + 1];
      attribute.setXYZ(
        index,
        size.boot * 0.02 + gap * share * share + base[index * 3] * size.boot * 0.07,
        top - share * reach,
        base[index * 3 + 2] * size.boot * 0.4,
      );
    }
    attribute.needsUpdate = true;
    tongue.geometry.computeVertexNormals();
    tongue.geometry.computeBoundingSphere();
  };

  return {
    root: parts.root,
    wave,
    look,
    resize(next) {
      size = next;
      parts.resize(next);
      wave.position.set(0, next.foot, -next.d * 0.1);
      wave.scale.set(next.d * 0.9, next.length, 1);
      pulse.position.set(next.boot * 0.1, next.foot * 0.36, 0.01);
      pulse.scale.setScalar(next.boot * 1.7);
    },
    swing(seconds, level) {
      const beat = Math.sin(seconds * TONGUE_RATE);
      const open = 0.55 + 0.45 * beat * Math.min(1, level * 3);
      bend(size.boot * 0.3 * (level > 0 ? open : 0.6));
      pulseLook.opacity = level * Math.max(0, beat) * 0.7;
    },
  };
}

function table(context: PartContext): Group {
  const root = namedGroup('benchTable');
  const batch = new Batch(context);
  const [x0, x1] = TABLE.x;
  const [z0, z1] = TABLE.z;
  batch.add(STRUCTURE_GROUP, 'oak', slab(x0, x1, BENCH.tableY - TABLE.top, BENCH.tableY, z0, z1));
  batch.add(
    STRUCTURE_GROUP,
    'oakDark',
    slab(x0 + 0.05, x1 - 0.05, BENCH.tableY - 0.13, BENCH.tableY - TABLE.top, z0 + 0.05, z1 - 0.05),
  );
  [x0 + 0.05, x1 - 0.05 - TABLE.leg].forEach((x) =>
    [z0 + 0.05, z1 - 0.05 - TABLE.leg].forEach((z) =>
      batch.add(
        STRUCTURE_GROUP,
        'oakDark',
        slab(x, x + TABLE.leg, 0, BENCH.tableY - TABLE.top, z, z + TABLE.leg),
      ),
    ),
  );
  PIPE_STOP_IDS.forEach((stop) =>
    batch.add(
      STRUCTURE_GROUP,
      'brass',
      slab(
        BENCH.x[stop] - 0.06,
        BENCH.x[stop] + 0.06,
        BENCH.tableY,
        BENCH.tableY + 0.008,
        BENCH.z - 0.09,
        BENCH.z + 0.01,
      ),
    ),
  );
  return batch.flush(root);
}

function sizeFor(stop: PipeStopId, note: number): Size {
  const hz = noteHz(note);
  const { diameterM, footM, lengthM } = pipeSize(STOP_FAMILY[stop], hz);
  return {
    d: diameterM * WIDEN,
    foot: footM,
    length: lengthM,
    boot: Math.max(principalDiameter(hz) * BOOT_SHARE * WIDEN, MIN_BOOT_M),
  };
}

export function buildBench(context: PartContext): SceneUnit {
  const root = namedGroup('bench');
  root.add(table(context));
  const stopper = new Assembled(context, 'stopper');
  const pipes = {
    principal8: openPipe(context),
    gedackt8: stoppedPipe(context, stopper),
    trumpet8: reedPipe(context),
  };
  PIPE_STOP_IDS.forEach((stop) => {
    pipes[stop].root.position.set(BENCH.x[stop], BENCH.tableY, BENCH.z);
    root.add(pipes[stop].root);
  });
  const anchor = (part: PartId) => [part, anchorAt(root, 0, 0, BENCH.z)] as const;
  const anchors = new Map<PartId, Object3D>([
    anchor('openPipe'),
    anchor('stoppedPipe'),
    anchor('stopper'),
    anchor('reedPipe'),
    anchor('tongue'),
    anchor('shallot'),
    anchor('tuningWire'),
  ]);
  const put = (part: PartId, x: number, y: number) => {
    const found = anchors.get(part) as Object3D;
    found.position.set(x, BENCH.tableY + y, BENCH.z + 0.01);
  };
  let shownNote = -1;
  let level = 0;
  let time = 0;

  const resize = (note: number) => {
    shownNote = note;
    const sizes = {
      principal8: sizeFor('principal8', note),
      gedackt8: sizeFor('gedackt8', note),
      trumpet8: sizeFor('trumpet8', note),
    };
    PIPE_STOP_IDS.forEach((stop) => pipes[stop].resize(sizes[stop]));
    const { principal8: open, gedackt8: stopped, trumpet8: reed } = sizes;
    put('openPipe', BENCH.x.principal8 - open.d / 2, open.foot + open.length * 0.6);
    put('stoppedPipe', BENCH.x.gedackt8 - stopped.d / 2, stopped.foot + stopped.length * 0.45);
    put('stopper', BENCH.x.gedackt8, stopped.foot + stopped.length + stopped.d * 0.6);
    put('reedPipe', BENCH.x.trumpet8 + reed.d * 0.35, reed.foot + reed.length * 0.65);
    put('tongue', BENCH.x.trumpet8 + reed.boot * 0.15, reed.foot * 0.45);
    put('shallot', BENCH.x.trumpet8 - reed.boot * 0.28, reed.foot * 0.62);
    put('tuningWire', BENCH.x.trumpet8 + reed.boot * 0.34, reed.foot + reed.boot * 0.8);
  };

  const levels = { principal8: 0, gedackt8: 0, trumpet8: 0 };
  const clock = () => {
    PIPE_STOP_IDS.forEach((stop) => {
      pipes[stop].look.uniforms.uTime.value = time;
      pipes[stop].look.uniforms.uLevel.value = levels[stop];
    });
    pipes.trumpet8.swing(time, level);
  };

  return {
    root,
    anchors,
    setState(state: AssemblyState) {
      root.visible = state.station === 'bench';
      if (state.note !== shownNote) resize(state.note);
      PIPE_STOP_IDS.forEach((stop) => {
        levels[stop] = state.pipes.find((pipe) => pipe.stop === stop)?.level ?? 0;
      });
      level = levels.trumpet8;
      clock();
    },
    animate(seconds) {
      time = seconds;
      if (root.visible) clock();
    },
  };
}
