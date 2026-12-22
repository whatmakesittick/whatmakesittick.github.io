import { BoxGeometry, CylinderGeometry } from 'three';
import type { BufferGeometry, InstancedMesh, Material, Mesh, Object3D } from 'three';
import { meshOf } from '@core/scene/meshes';
import { anchorAt } from '@core/scene/parts';
import { STOP_IDS } from '../../ids';
import type { AssemblyState, PartId, StopId } from '../../ids';
import { CHEST_TOP_Y, KEY_NOTES, pipeX, pipeZ } from '../../model/layout';
import { STOP_FAMILY } from '../../model/stops';
import type { FinishName } from '../finishes';
import {
  bodyGeometry,
  flareGeometry,
  footGeometry,
  lipGeometry,
  mouthSlotGeometry,
  rimGeometry,
  stopperGeometry,
  woodBodyGeometry,
  woodLipGeometry,
  woodSlotGeometry,
} from '../geometry/pipes';
import { merged } from '../geometry/solids';
import { commitInstances, instancedOf, materialOf, namedGroup, setInstance } from './context';
import type { PartContext, SceneUnit } from './context';
import { ALL_PIPES, mouthY, topY } from './pipeTable';
import type { RankPipe } from './pipeTable';

type Triple = readonly [number, number, number];

interface Pose {
  position: Triple;
  scale: Triple;
}

interface Layer {
  geometry: BufferGeometry;
  finish: FinishName;
  accent?: boolean;
  pose(pipe: RankPipe): Pose;
}

const BOOT_SHARE = 0.55;
const MIN_BOOT_M = 0.022;
const BOOT_HEIGHT = 0.8;

const body = (pipe: RankPipe): Pose => ({
  position: [pipe.x, mouthY(pipe), pipe.z],
  scale: [pipe.diameterM, pipe.lengthM, pipe.diameterM],
});

const foot = (pipe: RankPipe): Pose => ({
  position: [pipe.x, CHEST_TOP_Y, pipe.z],
  scale: [pipe.diameterM, pipe.footM, pipe.diameterM],
});

const mouth = (pipe: RankPipe): Pose => ({
  position: [pipe.x, mouthY(pipe), pipe.z],
  scale: [pipe.diameterM, pipe.diameterM, pipe.diameterM],
});

function bootWidth(pipe: RankPipe): number {
  return Math.max(pipe.diameterM * BOOT_SHARE, MIN_BOOT_M);
}

const boot = (pipe: RankPipe): Pose => ({
  position: [pipe.x, CHEST_TOP_Y, pipe.z],
  scale: [bootWidth(pipe), pipe.footM * BOOT_HEIGHT, bootWidth(pipe)],
});

const block = (pipe: RankPipe): Pose => ({
  position: [pipe.x, CHEST_TOP_Y + pipe.footM * BOOT_HEIGHT, pipe.z],
  scale: [bootWidth(pipe) * 1.18, pipe.footM * (1 - BOOT_HEIGHT), bootWidth(pipe) * 1.18],
});

const wire = (pipe: RankPipe): Pose => ({
  position: [pipe.x + bootWidth(pipe) * 0.45, mouthY(pipe), pipe.z + bootWidth(pipe) * 0.2],
  scale: [1, pipe.footM * 0.45, 1],
});

const stopper = (pipe: RankPipe): Pose => ({
  position: [pipe.x, topY(pipe), pipe.z],
  scale: [pipe.diameterM, pipe.diameterM * 0.8, pipe.diameterM],
});

function metalLayers(finish: FinishName, lip: FinishName): Layer[] {
  return [
    { geometry: footGeometry(), finish, accent: true, pose: foot },
    { geometry: merged([bodyGeometry(), rimGeometry()]), finish, accent: true, pose: body },
    { geometry: mouthSlotGeometry(), finish: 'mouthDark', pose: mouth },
    { geometry: lipGeometry(), finish: lip, pose: mouth },
  ];
}

function woodLayers(): Layer[] {
  return [
    { geometry: footGeometry(), finish: 'spotted', pose: foot },
    { geometry: woodBodyGeometry(), finish: 'pine', accent: true, pose: body },
    { geometry: woodSlotGeometry(), finish: 'mouthDark', pose: mouth },
    { geometry: woodLipGeometry(), finish: 'oak', pose: mouth },
    { geometry: stopperGeometry(), finish: 'oakDark', pose: stopper },
  ];
}

function bootGeometry(): BufferGeometry {
  return merged([
    new CylinderGeometry(0.5, 0.18, 0.3, 14, 1, true).translate(0, 0.15, 0),
    new CylinderGeometry(0.5, 0.5, 0.7, 14, 1, true).translate(0, 0.65, 0),
  ]);
}

function reedLayers(): Layer[] {
  const disc = new CylinderGeometry(0.5, 0.5, 1, 16).translate(0, 0.5, 0);
  const rod = new BoxGeometry(0.0035, 1, 0.0035).translate(0, 0.5, 0);
  return [
    { geometry: bootGeometry(), finish: 'reedBoot', pose: boot },
    { geometry: disc, finish: 'brass', pose: block },
    {
      geometry: merged([flareGeometry(), rimGeometry()]),
      finish: 'reedMetal',
      accent: true,
      pose: body,
    },
    { geometry: rod, finish: 'brass', pose: wire },
  ];
}

const LAYERS: Readonly<Record<StopId, () => Layer[]>> = {
  principal8: () => metalLayers('facade', 'facadeLip'),
  octave4: () => metalLayers('spotted', 'spottedLip'),
  fifteenth2: () => metalLayers('spotted', 'spottedLip'),
  mixture: () => metalLayers('spotted', 'spottedLip'),
  gedackt8: woodLayers,
  trumpet8: reedLayers,
};

interface Accents {
  played: FinishName;
  live: FinishName;
}

function accentsOf(stop: StopId): Accents {
  return STOP_FAMILY[stop] === 'flute'
    ? { played: 'playedWood', live: 'liveWood' }
    : { played: 'playedMetal', live: 'liveMetal' };
}

class Rank {
  readonly root;
  readonly anchor: Object3D;
  readonly stop: StopId;
  private readonly pipes: readonly RankPipe[];
  private readonly layers: readonly Layer[];
  private readonly rows: InstancedMesh[];
  private readonly played: Mesh[][];
  private readonly tinted: { idle: Material; live: Material };

  constructor(context: PartContext, stop: StopId) {
    this.stop = stop;
    this.root = namedGroup(stop);
    this.pipes = ALL_PIPES.filter((pipe) => pipe.stop === stop);
    this.layers = LAYERS[stop]();
    this.rows = this.layers.map((layer) =>
      instancedOf(
        context,
        layer.geometry,
        materialOf(context, stop, layer.finish, 'rows'),
        this.pipes.length,
      ),
    );
    const accents = accentsOf(stop);
    this.tinted = {
      idle: materialOf(context, stop, accents.played, 'rows'),
      live: materialOf(context, stop, accents.live, 'rows'),
    };
    const perKey = this.pipes.length / KEY_NOTES.length;
    this.played = Array.from({ length: perKey }, () =>
      this.layers.map((layer) =>
        meshOf(
          context,
          layer.geometry,
          layer.accent ? this.tinted.idle : materialOf(context, stop, layer.finish, 'rows'),
        ),
      ),
    );
    this.root.add(...this.rows, ...this.played.flat());
    this.anchor = anchorAt(this.root, 0, CHEST_TOP_Y, pipeZ(stop, 0));
  }

  choose(note: number): void {
    this.layers.forEach((layer, index) => {
      const row = this.rows[index];
      this.pipes.forEach((pipe, at) => {
        const { position, scale } = layer.pose(pipe);
        setInstance(row, at, position, pipe.note === note ? [0, 0, 0] : scale);
      });
      commitInstances(row);
    });
    const mine = this.pipes.filter((pipe) => pipe.note === note);
    this.played.forEach((meshes, at) =>
      meshes.forEach((mesh, index) => {
        const { position, scale } = this.layers[index].pose(mine[at]);
        mesh.position.set(...position);
        mesh.scale.set(...scale);
      }),
    );
    this.anchor.position.set(pipeX(note), anchorY(mine[0]), mine[0].z + mine[0].diameterM / 2);
  }

  feed(drawn: boolean): void {
    this.played.forEach((meshes) =>
      meshes.forEach((mesh, index) => {
        if (this.layers[index].accent) mesh.material = drawn ? this.tinted.live : this.tinted.idle;
      }),
    );
  }
}

const ANCHOR_REACH_M: Readonly<Record<StopId, number>> = {
  principal8: 0.62,
  octave4: 0.4,
  fifteenth2: 0.2,
  mixture: 0.05,
  gedackt8: 0.5,
  trumpet8: 0.75,
};

function anchorY(pipe: RankPipe): number {
  return Math.min(topY(pipe), mouthY(pipe) + ANCHOR_REACH_M[pipe.stop]);
}

export function* buildRanks(context: PartContext) {
  const root = namedGroup('ranks');
  const ranks: Rank[] = [];
  for (const stop of STOP_IDS) {
    const rank = new Rank(context, stop);
    ranks.push(rank);
    root.add(rank.root);
    yield;
  }
  let shownNote = -1;
  const unit: SceneUnit = {
    root,
    anchors: new Map<PartId, Object3D>(ranks.map((rank) => [rank.stop, rank.anchor])),
    setState({ note, stops }: AssemblyState) {
      if (note !== shownNote) {
        shownNote = note;
        ranks.forEach((rank) => rank.choose(note));
      }
      ranks.forEach((rank) => rank.feed(stops.includes(rank.stop)));
    },
  };
  return unit;
}
