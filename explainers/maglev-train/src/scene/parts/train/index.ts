import type { Steps } from '@core/scene/pacing';
import { namedGroup } from '@core/scene/parts';
import type { AssemblyState, MotionReading, PartId } from '../../../ids';
import { ANCHOR_POINTS } from '../../../model';
import { applyTrainPose } from '../../pose';
import { label, sceneAnchor } from '../context';
import type { Frame, PartContext, Section } from '../context';
import { Ease } from '../ease';
import { RESTING_NUDGE } from '../nudge';
import { buildBody } from './body';
import { EDDY_GLOW } from './constants';
import { buildCutaway } from './cutaway';
import { LABEL_POINTS } from './labels';
import { buildMagnets } from './magnets';
import { buildSkids } from './skids';
import { buildSkirt } from './skirt';
import { buildWindows } from './windows';

const SCENE_ANCHORS = ['nose', 'tail', 'arm', 'cut'] as const;

export function* buildTrain(context: PartContext): Steps<Section> {
  const root = namedGroup('trainRoot');
  const posed = namedGroup('train', root);
  const ahead = namedGroup('trainAhead', posed);
  buildBody(context, posed, ahead);
  yield;
  const windows = buildWindows(context, posed);
  yield;
  const skirt = buildSkirt(context, posed, ahead);
  const magnets = buildMagnets(context, posed);
  yield;
  const skids = buildSkids(context, posed, ahead);
  const cutaway = buildCutaway(context, posed);
  const cutSets = [windows, skirt, magnets.showAhead, skids.showAhead];
  Object.entries(LABEL_POINTS).forEach(([part, point]) =>
    label(context, part as PartId, posed, point),
  );
  SCENE_ANCHORS.forEach((id) => sceneAnchor(context, id, posed, ANCHOR_POINTS[id]));
  const glow = new Ease(0);
  let nudge = RESTING_NUDGE;
  let current: AssemblyState | null = null;
  const pose = (motion: MotionReading) =>
    applyTrainPose(posed, { liftMm: motion.liftMm - nudge.gapMm }, nudge.lateralMm);

  return {
    root,
    setState(state: AssemblyState) {
      current = state;
      pose(state.motion);
      const whole = !state.view.cutaway;
      ahead.visible = whole;
      cutaway.visible = !whole;
      cutSets.forEach((showAhead) => showAhead(whole));
      skids.setSliding(state.motion.sliding);
      glow.aim(state.power.eddy ? 1 : 0);
    },
    animate(frame: Frame, state: AssemblyState) {
      const moved = frame.nudge !== nudge;
      nudge = frame.nudge;
      if (moved) pose((current ?? state).motion);
      glow.step(frame.delta);
      magnets.eddyMaterial.emissiveIntensity = glow.value * EDDY_GLOW.intensity;
      return glow.running;
    },
  };
}
