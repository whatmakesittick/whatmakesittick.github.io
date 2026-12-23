import { BoxGeometry, CylinderGeometry } from 'three';
import type { InstancedMesh, Mesh, Object3D } from 'three';
import { lerp } from '@core/math';
import { meshOf } from '@core/scene/meshes';
import { anchorAt } from '@core/scene/parts';
import type { AssemblyState, PartId } from '../../ids';
import {
  KEY_NOTES,
  PALLET,
  ROLLERBOARD,
  ROW_WIDTH_M,
  TRACKER_Z,
  keyX,
  pipeX,
} from '../../model/layout';
import { PALLET_TRAVEL_MM } from '../../model/note';
import { ACTION, MM } from '../constants';
import { slab } from '../geometry/solids';
import {
  Batch,
  commitInstances,
  instancedOf,
  materialOf,
  namedGroup,
  setInstance,
} from './context';
import type { PartContext, SceneUnit } from './context';

const ROD_OVERHANG_M = 0.014;
const RAIL_Z = [0.545, 0.565] as const;
const BATTEN_STEP_M = 0.55;
const ARM_Z = ROLLERBOARD.z + ACTION.armM / 2;

export function rollerY(note: number): number {
  return lerp(
    ACTION.rollerY[0],
    ACTION.rollerY[1],
    KEY_NOTES.indexOf(note) / (KEY_NOTES.length - 1),
  );
}

function span(note: number): { centre: number; length: number } {
  const [key, pipe] = [keyX(note), pipeX(note)];
  return { centre: (key + pipe) / 2, length: Math.abs(pipe - key) + ROD_OVERHANG_M * 2 };
}

interface Rows {
  rods: InstancedMesh;
  arms: InstancedMesh;
  trackers: InstancedMesh;
}

interface Played {
  rod: Mesh;
  arms: [Mesh, Mesh];
  trackers: [Mesh, Mesh];
}

function placeRows({ rods, arms, trackers }: Rows, hidden: number): void {
  KEY_NOTES.forEach((note, index) => {
    const shown = note === hidden ? 0 : 1;
    const y = rollerY(note);
    const { centre, length } = span(note);
    setInstance(rods, index, [centre, y, ROLLERBOARD.z], [length * shown, shown, shown]);
    const ends = [keyX(note), pipeX(note)];
    ends.forEach((x, end) =>
      setInstance(arms, index * 2 + end, [x, y, ARM_Z], [shown, shown, shown]),
    );
    const lower = y - ACTION.jointY;
    const upper = PALLET.pullDownY - y;
    setInstance(
      trackers,
      index * 2,
      [keyX(note), ACTION.jointY + lower / 2, TRACKER_Z],
      [shown, lower * shown, shown],
    );
    setInstance(
      trackers,
      index * 2 + 1,
      [pipeX(note), y + upper / 2, TRACKER_Z],
      [shown, upper * shown, shown],
    );
  });
  [rods, arms, trackers].forEach(commitInstances);
}

function frame(context: PartContext): Batch {
  const half = ROW_WIDTH_M / 2 + 0.05;
  const batch = new Batch(context);
  const [bottom, top] = ROLLERBOARD.y;
  batch.add('rollerboard', 'oak', slab(-half, half, bottom - 0.035, bottom, ...RAIL_Z));
  batch.add('rollerboard', 'oak', slab(-half, half, top, top + 0.035, ...RAIL_Z));
  for (let x = -half; x <= half + 0.001; x += (2 * half) / Math.round((2 * half) / BATTEN_STEP_M)) {
    batch.add(
      'rollerboard',
      'oak',
      slab(x - 0.012, x + 0.012, bottom, top, RAIL_Z[0], RAIL_Z[0] + 0.008),
    );
  }
  KEY_NOTES.forEach((note) => {
    const y = rollerY(note);
    const { centre, length } = span(note);
    [-1, 1].forEach((side) => {
      const x = centre + (side * length) / 2;
      batch.add(
        'rollerboard',
        'pine',
        slab(x - 0.003, x + 0.003, y - 0.003, y + 0.003, RAIL_Z[0], ROLLERBOARD.z),
      );
    });
  });
  return batch;
}

export function buildAction(context: PartContext): SceneUnit {
  const root = namedGroup('action');
  const rollers = namedGroup('rollerboard');
  const trackerRoot = namedGroup('trackers');
  const count = KEY_NOTES.length;
  const rodGeometry = new CylinderGeometry(ACTION.rodRadiusM, ACTION.rodRadiusM, 1, 7).rotateZ(
    Math.PI / 2,
  );
  const arm = new BoxGeometry(ACTION.armSizeM, ACTION.armSizeM, ACTION.armM);
  const strip = new BoxGeometry(ACTION.trackerM, 1, ACTION.trackerM);
  const rows: Rows = {
    rods: instancedOf(context, rodGeometry, materialOf(context, 'rollerboard', 'iron'), count),
    arms: instancedOf(context, arm, materialOf(context, 'rollerboard', 'iron'), count * 2),
    trackers: instancedOf(context, strip, materialOf(context, 'trackers', 'pine'), count * 2),
  };
  const thickRod = new CylinderGeometry(
    ACTION.playedRodRadiusM,
    ACTION.playedRodRadiusM,
    1,
    12,
  ).rotateZ(Math.PI / 2);
  const thickArm = new BoxGeometry(0.01, 0.009, ACTION.armM).translate(0, 0, ACTION.armM / 2);
  const thickStrip = new BoxGeometry(ACTION.playedTrackerM, 1, ACTION.playedTrackerM);
  context.tracker.track(thickArm);
  context.tracker.track(thickStrip);
  const accent = materialOf(context, 'rollerboard', 'accent');
  const pull = materialOf(context, 'trackers', 'accent');
  const played: Played = {
    rod: meshOf(context, thickRod, accent),
    arms: [meshOf(context, thickArm, accent), meshOf(context, thickArm, accent)],
    trackers: [meshOf(context, thickStrip, pull), meshOf(context, thickStrip, pull)],
  };
  frame(context).flush(rollers);
  rollers.add(rows.rods, rows.arms, played.rod, ...played.arms);
  trackerRoot.add(rows.trackers, ...played.trackers);
  root.add(rollers, trackerRoot);

  const rollerAnchor = anchorAt(rollers, 0, 0, ROLLERBOARD.z + 0.01);
  const trackerAnchor = anchorAt(trackerRoot, 0, 0, TRACKER_Z);
  const anchors = new Map<PartId, Object3D>([
    ['rollerboard', rollerAnchor],
    ['trackers', trackerAnchor],
  ]);
  let shownNote = -1;

  const choose = (note: number) => {
    shownNote = note;
    placeRows(rows, note);
    const y = rollerY(note);
    const { centre, length } = span(note);
    played.rod.position.set(centre, y, ROLLERBOARD.z);
    played.rod.scale.x = length;
    played.arms[0].position.set(keyX(note), y, ROLLERBOARD.z);
    played.arms[1].position.set(pipeX(note), y, ROLLERBOARD.z);
    rollerAnchor.position.set(lerp(keyX(note), pipeX(note), 0.65), y, ROLLERBOARD.z + 0.01);
    trackerAnchor.position.set(keyX(note), lerp(ACTION.jointY, y, 0.45), TRACKER_Z);
  };

  const move = (note: number, dip: number) => {
    const drop = dip * PALLET_TRAVEL_MM * MM;
    const turn = Math.atan(drop / ACTION.armM);
    const y = rollerY(note);
    played.arms.forEach((each) => (each.rotation.x = turn));
    played.rod.rotation.x = turn;
    const [lower, upper] = played.trackers;
    lower.position.set(keyX(note), (ACTION.jointY + y) / 2 - drop, TRACKER_Z);
    lower.scale.y = y - ACTION.jointY;
    upper.position.set(pipeX(note), (y + PALLET.pullDownY) / 2 - drop, TRACKER_Z);
    upper.scale.y = PALLET.pullDownY - y;
  };

  return {
    root,
    anchors,
    setState({ note, keyDip, view }: AssemblyState) {
      rollers.visible = view.cutaway;
      trackerRoot.visible = view.cutaway;
      if (note !== shownNote) choose(note);
      move(note, keyDip);
    },
  };
}
