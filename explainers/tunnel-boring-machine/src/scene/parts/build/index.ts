import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  Color,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  RepeatWrapping,
} from 'three';
import { smoothstep } from '@core/math';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import type { AssemblyState, PartId, RunReading, SoilId } from '../../../ids';
import { RING } from '../../../model/constants';
import { BACKUP, KEY_INDEX, SEGMENTS, SHIELD, segmentCentre } from '../../../model/layout';
import { D_START } from '../../../model/route';
import { travelAt } from '../../../model/timeline';
import { SOIL_COLORS, THEME } from '../../../theme';
import { FINISH } from '../../finishes';
import { instancedOf, materialOf, owned, namedGroup } from '../context';
import type { PartContext, SceneUnit } from '../context';
import { COLUMN_X, PIPES, buildBackup, dashTubes } from './backup';
import { ERECTOR_LAMP_COUNT, RING_LOOK, buildErector } from './erector';
import { buildForces } from './forces';
import { buildJacks } from './jacks';
import { buildRingGeometry, gapMatrix, poseMatrix } from './segments';
import { lampLit, pieceMatrices, posed } from './shading';
import { pieceTexture } from './textures';
import { buildTail } from './tail';
import { TUNNEL_LAMP, buildTunnel, ringFront } from './tunnel';
import type { RingFrame } from './tunnel';

const RATE_STEP = 0.05;
const STREAK = [4, 8] as const;
const NEWEST_AT_PORTAL = 1 + Math.floor((D_START - 0.01 - RING.width) / RING.width);
const BACKUP_LAMPS = Math.floor((-18 - BACKUP.end) / BACKUP.lampSpacing) + 1;
const LAMP_Y = 3.25;
const DASH_SPEED = 0.9;

function ringFrame(state: AssemblyState): RingFrame {
  const { run, phase } = state;
  const rate =
    Math.abs(travelAt(phase + RATE_STEP) - travelAt(phase - RATE_STEP)) /
    (2 * RATE_STEP) /
    RING.width;
  const streak = smoothstep(rate, STREAK[0], STREAK[1]);
  const early = run.phase === 'push' || run.phase === 'build';
  const travel =
    streak >= 0.5
      ? RING.width * (Math.floor((run.travel - RING.width) / RING.width) + 1.5)
      : run.travel;
  const newest = early ? 0 : Math.min(run.ringsBuilt, NEWEST_AT_PORTAL);
  return { travel, newest, streak };
}

function strokes(run: RunReading, frame: RingFrame): readonly number[] {
  if (run.phase !== 'climb' && run.phase !== 'lastMetres') return run.jackStrokes;
  const stroke = SHIELD.thrustRingZ - ringFront(frame, frame.newest);
  return run.jackStrokes.map((value) =>
    run.phase === 'lastMetres' && value < stroke ? value : stroke,
  );
}

function dashTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 32;
  const g = canvas.getContext('2d');
  if (g) {
    g.fillStyle = '#000000';
    g.fillRect(0, 0, 8, 32);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 4, 8, 10);
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
}

function recolourDashes(mesh: Mesh, soil: SoilId): void {
  const colours = mesh.geometry.getAttribute('color');
  const position = mesh.geometry.getAttribute('position');
  const feed = new Color(THEME.feedFlow);
  const discharge = new Color(SOIL_COLORS[soil]).multiplyScalar(1.6);
  for (let i = 0; i < colours.count; i += 1) {
    const isFeed =
      Math.abs(position.getX(i) - PIPES[0].x) < Math.abs(position.getX(i) - PIPES[1].x);
    const tone = isFeed ? feed : discharge;
    colours.setXYZ(i, tone.r, tone.g, tone.b);
  }
  colours.needsUpdate = true;
}

export function* buildBuild(context: PartContext): Steps<SceneUnit> {
  yield;
  const pieces = context.tracker.track(pieceTexture());
  const uStreak = { value: 0 };
  const tunnel = buildTunnel(
    context,
    pieces,
    { uStreak, uPoolPhase: { value: 0 } },
    { uStreak, uPoolPhase: { value: 0 } },
  );
  yield;
  const pose = pieceMatrices();
  const erector = buildErector(context);
  const ringMaterial = lampLit(
    posed(materialOf(context, 'ring', { ...FINISH.concrete, map: pieces }), pose),
    'ring',
    erector.lamps,
    RING_LOOK,
  );
  const building = new Mesh(context.tracker.track(buildRingGeometry()), ringMaterial);
  building.frustumCulled = false;
  const ringAnchor = new Object3D();
  const keyAnchor = new Object3D();
  const ringGroup = namedGroup('ring', tunnel.root, building, ringAnchor, keyAnchor);
  const jacks = buildJacks(context);
  yield;
  const tail = buildTail(context);
  yield;
  const backup = buildBackup(context);
  const dashMap = context.tracker.track(dashTexture());
  const dashMaterial = owned(
    context,
    'slurryPipes',
    new MeshBasicMaterial({
      map: dashMap,
      vertexColors: true,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  );
  const dashes = new Mesh(context.tracker.track(dashTubes()), dashMaterial);
  const lamps = instancedOf(
    context,
    new BoxGeometry(0.28, 0.14, 1.1),
    materialOf(context, UNDIMMED_GROUP, FINISH.lamp),
    BACKUP_LAMPS * 2 + TUNNEL_LAMP.count + ERECTOR_LAMP_COUNT,
  );
  lamps.frustumCulled = false;
  const forces = buildForces(context);
  yield;
  const root = namedGroup(
    'build',
    ringGroup,
    jacks.root,
    erector.root,
    tail.root,
    backup.root,
    dashes,
    lamps,
    forces.root,
  );
  const anchors = new Map<PartId, Object3D>([
    ['jacks', jacks.anchor],
    ['erector', erector.anchor],
    ['ring', ringAnchor],
    ['keySegment', keyAnchor],
    ['tailSeal', tail.seal],
    ['grout', tail.grout],
    ['gantries', backup.gantries],
    ['slurryPipes', backup.pipes],
    ['forceArrows', forces.anchor],
  ]);
  const dummy = new Object3D();
  const placeLamps = () => {
    let slot = 0;
    for (let i = 0; i < BACKUP_LAMPS; i += 1) {
      [-1, 1].forEach((side) => {
        dummy.position.set(side * COLUMN_X, LAMP_Y, -18 - i * BACKUP.lampSpacing);
        dummy.updateMatrix();
        lamps.setMatrixAt(slot, dummy.matrix);
        slot += 1;
      });
    }
    for (let i = 0; i < TUNNEL_LAMP.count; i += 1) {
      const z = tunnel.lampZ(i);
      dummy.position.set(TUNNEL_LAMP.x, TUNNEL_LAMP.y, z);
      dummy.updateMatrix();
      lamps.setMatrixAt(slot, dummy.matrix);
      slot += 1;
    }
    erector.fixtures.forEach((matrix) => {
      lamps.setMatrixAt(slot, matrix);
      slot += 1;
    });
    lamps.instanceMatrix.needsUpdate = true;
  };
  let soil = '';
  context.invalidate();
  return {
    root,
    anchors,
    setState(state: AssemblyState) {
      const { run } = state;
      const frame = ringFrame(state);
      uStreak.value = frame.streak;
      tunnel.setState(frame, run, state.cut);
      const early = run.phase === 'push' || run.phase === 'build';
      building.visible = early;
      SEGMENTS.forEach((_, index) =>
        poseMatrix(index, run.segments[index], pose.uPieces.value[index]),
      );
      gapMatrix(run.segments, pose.uPieces.value[SEGMENTS.length]);
      const key = run.segments[KEY_INDEX];
      const front = ringFront(frame, frame.newest);
      keyAnchor.position.set(
        ...(early && key.state !== 'hidden'
          ? segmentCentre(key)
          : segmentCentre({ ...key, radial: 0, axial: 0, z: front - 1 })),
      );
      ringAnchor.position.set(-6.3, -3.2, front - RING.width / 2);
      const jackStrokes = strokes(run, frame);
      jacks.setStrokes(jackStrokes);
      erector.setState(run, state.phase);
      tail.setState(state.cut === 'none', state.view.flow, state.phase);
      dashes.visible = state.view.flow;
      if (state.view.flow) {
        dashMap.offset.y = -(state.phase * DASH_SPEED) % 1;
        if (soil !== state.soil) {
          soil = state.soil;
          recolourDashes(dashes, state.soil);
        }
      }
      placeLamps();
      const mean = jackStrokes.reduce((sum, value) => sum + value, 0) / jackStrokes.length;
      forces.setState(run, state.view.forces, SHIELD.thrustRingZ - mean);
    },
  };
}
