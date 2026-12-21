import { describe, expect, it, vi } from 'vitest';
import { Object3D, Vector3 } from 'three';
import { MaterialLibrary } from '@core/scene/materials';
import { runNow } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import type { SceneTextures } from '@core/scene/textures';
import type { AssemblyState, KneeReading } from '../../../ids';
import { UNFINISHED_ROOT } from '../../../model/layout';
import { forwardKinematics, restPose } from '../../../model/skeleton';
import type { PartContext } from '../context';
import { buildRobots } from '.';
import type { FigureMount, RobotView } from './kit';

const seen = vi.hoisted(() => ({ views: [] as RobotView[], mounts: [] as FigureMount[] }));

vi.mock('../shell', () => ({
  *buildShell() {
    yield;
    return {
      mount(figure: FigureMount) {
        seen.mounts.push(figure);
        const visor = new Object3D();
        figure.segment('head').add(visor);
        const fixed = figure.role === 'unfinished' ? [['lightStrip', visor] as const] : [];
        return {
          labels: new Map([['head', visor]]),
          fixedLabels: new Map(fixed),
          setState: (_state: AssemblyState, view: RobotView) => seen.views.push(view),
        };
      },
    };
  },
}));

const KNEE = { angle: 0 } as KneeReading;
const FRAME_SECONDS = 0.1;
const EASE_FRAMES = 3;
const HALF = 0.5;

function stateAt(share: number, instant: boolean): AssemblyState {
  const pose = restPose();
  const hanging = { ...pose, root: { ...UNFINISHED_ROOT } };
  const reading = {
    seconds: 0,
    fit: { fitted: false },
    pose,
    skeleton: forwardKinematics(pose),
    knee: KNEE,
    grip: { holding: false, squeeze: 0, need: 0, slipping: false, partWeight: 0 },
    unfinished: { pose: hanging, skeleton: forwardKinematics(hanging), knee: KNEE, light: 0 },
  };
  const view = { shell: true, forces: false, cables: false, labels: true };
  return { reading, view, focus: 'all', shell: { share, instant } } as unknown as AssemblyState;
}

function build() {
  seen.mounts.length = 0;
  seen.views.length = 0;
  const context: PartContext = {
    materials: new MaterialLibrary(),
    textures: { dispose: () => undefined } as unknown as SceneTextures,
    tracker: new ResourceTracker(),
    environment: null,
    invalidate: () => undefined,
    scheme: 'dark',
    software: false,
  };
  return runNow(buildRobots(context));
}

function lastView(role: RobotView['role']): RobotView | undefined {
  return seen.views.filter((view) => view.role === role).pop();
}

describe('robots builder', () => {
  it('mounts each module once per robot on segment groups that follow the skeleton', () => {
    const robots = build();
    expect(seen.mounts.map(({ role }) => role)).toEqual(['walker', 'unfinished']);
    const [walker] = seen.mounts;
    expect(walker.segment('head')).toBe(walker.segment('head'));
    expect(walker.segment('head').parent).toBe(robots.walker.segments.get('head'));
    robots.setState(stateAt(1, true));
    robots.group.updateMatrixWorld(true);
    const head = robots.unfinished.segments.get('head')?.getWorldPosition(new Vector3());
    const hangingHead = stateAt(1, true).reading.unfinished.skeleton.head.position;
    expect(head?.toArray()).toEqual([...hangingHead]);
  });

  it('takes the modules labels and fills the rest on the right segments', () => {
    const robots = build();
    const visor = robots.walker.bodyLabels.get('head');
    expect(visor?.parent?.parent).toBe(robots.walker.segments.get('head'));
    const knee = robots.unfinished.bodyLabels.get('kneeMotor');
    expect(knee?.parent?.parent).toBe(robots.unfinished.segments.get('rightThigh'));
    expect(robots.labels.get('lightStrip')?.parent?.parent).toBe(
      robots.unfinished.segments.get('head'),
    );
    expect(robots.labels.get('kneeBay')?.parent?.parent).toBe(
      robots.unfinished.segments.get('rightThigh'),
    );
  });

  it('eases the walker shell, keeps the unfinished robot bare and settles', () => {
    const robots = build();
    robots.setState(stateAt(1, false));
    expect(robots.update(FRAME_SECONDS, 1)).toBe(false);
    robots.setState(stateAt(0, false));
    expect(lastView('walker')?.shell).toBe(1);
    expect(lastView('unfinished')?.shell).toBe(0);
    expect(robots.update(FRAME_SECONDS, 1)).toBe(true);
    const midway = lastView('walker')?.shell ?? 0;
    expect(midway).toBeGreaterThan(0);
    expect(midway).toBeLessThan(1);
    Array.from({ length: EASE_FRAMES }).forEach(() => robots.update(FRAME_SECONDS, 1));
    expect(lastView('walker')?.shell).toBe(0);
    expect(robots.update(FRAME_SECONDS, 1)).toBe(false);
    robots.setState(stateAt(HALF, true));
    expect(lastView('walker')?.shell).toBe(HALF);
    expect(robots.update(FRAME_SECONDS, 1)).toBe(false);
  });
});
