import { Group } from 'three';
import type { Object3D } from 'three';
import { activeScheme } from '@core/theme';
import type { Steps } from '@core/scene/pacing';
import type { AssemblyState } from '../../../ids';
import { surfaceY } from '../../../model/layout';
import { SCHEME_COLORS } from '../../../theme';
import type { BuildContext } from '../context';
import { Airflow } from './airflow';
import { PlaybackClock } from './clock';
import { CentreOfMassOverlay } from './centreOfMass';
import { EFFECTS_LOOKS } from './constants';
import { SurfaceDecals } from './decals';
import { Downwash } from './downwash';
import { ForceOverlay } from './forces';
import { boardFrame, emptyFrame } from './frame';

export interface Effects {
  worldRoot: Group;
  boardRoot: Group;
  anchors: Readonly<Record<'wake' | 'forceArrows' | 'centreOfMass', Object3D>>;
  setState(state: AssemblyState): void;
  update(deltaSeconds: number): boolean;
  dispose(): void;
}

export function* buildEffects(context: BuildContext): Steps<Effects> {
  const scheme = activeScheme();
  const look = EFFECTS_LOOKS[scheme];
  const colours = SCHEME_COLORS[scheme];
  const worldRoot = new Group();
  const boardRoot = new Group();
  const downwash = new Downwash(context, look, colours.rim);
  const decals = new SurfaceDecals(context, look, colours.rim, scheme);
  worldRoot.add(decals.shadow, decals.glow, downwash.points);
  yield;
  const airflow = new Airflow(context, look);
  worldRoot.add(airflow.mesh);
  yield;
  const forces = new ForceOverlay(context, look, colours);
  const centre = new CentreOfMassOverlay(context, look, colours);
  boardRoot.add(forces.object, centre.object);
  yield;
  const frame = emptyFrame();
  const clock = new PlaybackClock();

  return {
    worldRoot,
    boardRoot,
    anchors: { wake: downwash.anchor, forceArrows: forces.anchor, centreOfMass: centre.anchor },
    setState(state) {
      const { flight } = state;
      clock.observe(state);
      boardFrame(flight, frame);
      downwash.setState(flight, decals.setState(flight, frame));
      airflow.setState(state, frame, downwash.centre, surfaceY(flight.surface));
      forces.setState(state, frame);
      centre.setState(state, frame);
    },
    update(deltaSeconds) {
      const moving = [
        downwash.update(clock.tick(deltaSeconds)),
        airflow.update(deltaSeconds),
        forces.update(deltaSeconds),
        centre.update(deltaSeconds),
      ];
      return moving.some(Boolean);
    },
    dispose() {
      worldRoot.removeFromParent();
      boardRoot.removeFromParent();
    },
  };
}
