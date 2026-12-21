import { Group } from 'three';
import type { Object3D } from 'three';
import { smoothstep } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import type { AssemblyState } from '../../../ids';
import { applySkeleton } from '../../pose';
import type { PartContext } from '../context';
import { buildHands } from '../hands';
import { buildInternals } from '../internals';
import { buildShell } from '../shell';
import type { BodyLabelId, BuildRobots, FixedLabelId, RobotFigure, RobotsPart } from '../types';
import { bindEnvironment } from './environment';
import { bodyLabelsOf, fixedLabelsOf, mountOn, segmentFigure } from './figure';
import type { Figure } from './figure';
import type { ModuleInstance, RobotModule, RobotRole, RobotView } from './kit';

const EASE_SECONDS = 0.3;

interface Ease {
  from: number;
  to: number;
  elapsed: number;
}

interface Mounted {
  readonly figure: Figure;
  readonly instances: readonly ModuleInstance[];
  readonly robot: RobotFigure;
}

function* buildModules(context: PartContext): Steps<RobotModule[]> {
  const modules: RobotModule[] = [];
  for (const build of [buildShell, buildInternals, buildHands]) {
    modules.push(yield* build(context));
    yield;
  }
  return modules;
}

function mountAll(modules: readonly RobotModule[], role: RobotRole): Mounted {
  const figure = segmentFigure();
  const instances = modules.map((module) => module.mount(mountOn(figure, role)));
  const given = new Map<BodyLabelId, Object3D>(instances.flatMap(({ labels }) => [...labels]));
  const robot = {
    group: figure.group,
    segments: figure.segments,
    bodyLabels: bodyLabelsOf(figure, given),
  };
  return { figure, instances, robot };
}

function walkerView({ reading }: AssemblyState, shell: number): RobotView {
  const { pose, skeleton, knee } = reading;
  return { role: 'walker', pose, skeleton, knee, shell };
}

function unfinishedView({ reading }: AssemblyState): RobotView {
  const { pose, skeleton, knee } = reading.unfinished;
  return { role: 'unfinished', pose, skeleton, knee, shell: 0 };
}

function shareOf({ from, to, elapsed }: Ease): number {
  return from + (to - from) * smoothstep(elapsed, 0, EASE_SECONDS);
}

export const buildRobots: BuildRobots = function* (context: PartContext): Steps<RobotsPart> {
  const modules = yield* buildModules(context);
  const walker = mountAll(modules, 'walker');
  yield;
  const unfinished = mountAll(modules, 'unfinished');
  const everyInstance = [...walker.instances, ...unfinished.instances];
  const given = new Map<FixedLabelId, Object3D>(
    everyInstance.flatMap(({ fixedLabels }) => [...(fixedLabels ?? [])]),
  );
  const labels = fixedLabelsOf(unfinished.figure, given);
  const group = new Group();
  group.add(walker.figure.group, unfinished.figure.group);
  bindEnvironment(group, context.environment);
  const ease: Ease = { from: 1, to: 1, elapsed: EASE_SECONDS };
  let latest: AssemblyState | null = null;

  const showWalker = (state: AssemblyState): void => {
    const view = walkerView(state, shareOf(ease));
    walker.instances.forEach((instance) => instance.setState(state, view));
  };

  const follow = ({ share, instant }: AssemblyState['shell'], first: boolean): void => {
    if (instant || first) Object.assign(ease, { from: share, to: share, elapsed: EASE_SECONDS });
    else if (share !== ease.to) Object.assign(ease, { from: shareOf(ease), to: share, elapsed: 0 });
  };

  return {
    group,
    labels,
    walker: walker.robot,
    unfinished: unfinished.robot,
    setState(state) {
      follow(state.shell, latest === null);
      latest = state;
      applySkeleton(walker.figure.segments, state.reading.skeleton);
      applySkeleton(unfinished.figure.segments, state.reading.unfinished.skeleton);
      showWalker(state);
      const view = unfinishedView(state);
      unfinished.instances.forEach((instance) => instance.setState(state, view));
    },
    update(deltaSeconds, cameraDistance) {
      const easing = ease.elapsed < EASE_SECONDS;
      if (easing && latest) {
        ease.elapsed = Math.min(EASE_SECONDS, ease.elapsed + deltaSeconds);
        showWalker(latest);
      }
      const moving = everyInstance.map(
        (instance) => instance.update?.(deltaSeconds, cameraDistance) ?? false,
      );
      return easing || moving.some(Boolean);
    },
    dispose() {
      modules.forEach((module) => module.dispose?.());
      group.clear();
    },
  };
};
