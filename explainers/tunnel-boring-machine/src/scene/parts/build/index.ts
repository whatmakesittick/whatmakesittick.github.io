import { Mesh, Object3D, Vector3 } from 'three';
import { smoothstep } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import type { AssemblyState, PartId } from '../../../ids';
import { RING } from '../../../model/constants';
import { KEY_INDEX, SEGMENTS, SHIELD, segmentCentre } from '../../../model/layout';
import { D_START } from '../../../model/route';
import { travelAt } from '../../../model/timeline';
import { FINISH } from '../../finishes';
import { materialOf, namedGroup } from '../context';
import type { PartContext, SceneUnit, ViewInfo } from '../context';
import { buildBackup } from './backup';
import { buildErector } from './erector';
import { buildForces } from './forces';
import { buildJacks } from './jacks';
import { buildRingGeometry, gapMatrix, poseMatrix } from './segments';
import { lit, pieceMatrices } from './shading';
import { buildTail } from './tail';
import { pieceTexture } from './textures';
import { buildTunnel, ringFront } from './tunnel';
import type { RingFrame } from './tunnel';

const RATE_STEP = 0.05;
const RING_AT_TAIL = new Vector3(0.02, RING.inner / 2 + 0.36, SHIELD.sections.tail[1] + 0.75);
const TAIL_CLOSE_M = 9;
const NEWEST_AT_PORTAL = 1 + Math.floor((D_START - 0.01 - RING.width) / RING.width);

function ringFrame({ run, phase }: AssemblyState): RingFrame {
  const rate =
    Math.abs(travelAt(phase + RATE_STEP) - travelAt(phase - RATE_STEP)) /
    (2 * RATE_STEP * RING.width);
  const streak = smoothstep(rate, 4, 8);
  const early = run.phase === 'push' || run.phase === 'build';
  return {
    travel:
      streak >= 0.5
        ? RING.width * (Math.floor((run.travel - RING.width) / RING.width) + 1.5)
        : run.travel,
    newest: early ? 0 : Math.min(run.ringsBuilt, NEWEST_AT_PORTAL),
    streak,
  };
}

export function* buildBuild(context: PartContext): Steps<SceneUnit> {
  yield;
  const pieces = context.tracker.track(pieceTexture());
  const uS = { value: 0 };
  const tunnel = buildTunnel(context, pieces, uS);
  yield;
  const pose = pieceMatrices();
  const erector = buildErector(context);
  const building = new Mesh(
    context.tracker.track(buildRingGeometry()),
    lit(materialOf(context, 'ring', { ...FINISH.concrete, map: pieces }), 'ring', {
      lamps: erector.lamps,
      look: [1, 0.35, 36, 1.4],
      gloss: 'smoothstep(.13,.06,vColor.g)*step(.04,vColor.g)',
      pieces: pose,
    }),
  );
  building.frustumCulled = false;
  const ringAnchor = new Object3D();
  const ringFar = new Vector3();
  let tailClose = false;
  const keyAnchor = new Object3D();
  const jacks = buildJacks(context);
  yield;
  const tail = buildTail(context);
  yield;
  const backup = buildBackup(context);
  const forces = buildForces(context);
  yield;
  const root = namedGroup(
    'build',
    namedGroup('ring', tunnel.root, building, ringAnchor, keyAnchor),
    jacks.root,
    erector.root,
    tail.root,
    backup.root,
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
  context.invalidate();
  return {
    root,
    anchors,
    setState(state: AssemblyState) {
      const { run } = state;
      const frame = ringFrame(state);
      uS.value = frame.streak;
      tunnel.setState(frame, run, state.cut);
      building.visible = run.phase === 'push' || run.phase === 'build';
      SEGMENTS.forEach((_, i) => poseMatrix(i, run.segments[i], pose.value[i]));
      gapMatrix(run.segments, pose.value[SEGMENTS.length]);
      const key = run.segments[KEY_INDEX];
      const front = ringFront(frame, frame.newest);
      keyAnchor.position.set(
        ...segmentCentre(
          building.visible && key.state !== 'hidden'
            ? key
            : { ...key, radial: 0, axial: 0, z: front - 1 },
        ),
      );
      ringFar.set(-6.3, -3.2, front - RING.width / 2);
      ringAnchor.position.copy(tailClose ? RING_AT_TAIL : ringFar);
      const strokeAll = SHIELD.thrustRingZ - front;
      const strokes = run.jackStrokes.map((value) =>
        run.phase === 'climb' || (run.phase === 'lastMetres' && value >= strokeAll)
          ? strokeAll
          : value,
      );
      jacks.setStrokes(strokes);
      erector.setState(run, state.phase);
      tail.setState(state.cut === 'none', state.view.flow, state.phase);
      backup.setFlow(state.view.flow, state.phase, state.soil);
      const mean = strokes.reduce((sum, value) => sum + value, 0) / strokes.length;
      forces.setState(run, state.view.forces, SHIELD.thrustRingZ - mean);
    },
    update(_deltaSeconds: number, view: ViewInfo) {
      const close = view.camera.distanceToSquared(RING_AT_TAIL) < TAIL_CLOSE_M ** 2;
      if (close === tailClose) return false;
      tailClose = close;
      ringAnchor.position.copy(close ? RING_AT_TAIL : ringFar);
      context.invalidate();
      return false;
    },
  };
}
