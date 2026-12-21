import { describe, expect, it, vi } from 'vitest';
import type { AssemblyState } from '../ids';
import { REVEAL } from '../model/reveal';
import { createHumanoidRobotStore } from '../state';
import { bindStore } from './bindings';
import type { SceneTargets } from './bindings';
import { STORY_VARIANT } from './controller';

const MID_WALK_S = 4.9;
const MID_REVEAL_S = 1.6;

function targets() {
  const states: AssemblyState[] = [];
  const robot = {
    build: vi.fn(async (state: AssemblyState) => void states.push(state)),
    setState: vi.fn((state: AssemblyState) => void states.push(state)),
    views: { frame: vi.fn() },
  };
  const labelVisibility = { setWanted: vi.fn() };
  const scene = {
    robot,
    labelVisibility,
    highlighter: { setHighlight: vi.fn() },
    labels: { show: vi.fn() },
  };
  return { scene: scene as unknown as SceneTargets, robot, states };
}

describe('humanoid robot bindings', () => {
  it('builds, frames the first chapter and pushes every change in alternating buffers', async () => {
    const store = createHumanoidRobotStore();
    const { scene, robot, states } = targets();
    const unbind = await bindStore(store, scene);
    expect(robot.views.frame).toHaveBeenLastCalledWith('walkFollow', false, STORY_VARIANT);
    store.getState().setPhase(MID_WALK_S);
    const [last, before] = states.slice(-2).reverse();
    expect(last.phase).toBe(MID_WALK_S);
    expect(last).not.toBe(before);
    store.getState().applyPreset('fit');
    expect(robot.views.frame).toHaveBeenLastCalledWith('bayClose', true, '');
    unbind();
  });

  it('switches the labels to the unfinished robot in its two views', async () => {
    const store = createHumanoidRobotStore();
    const { scene, states } = targets();
    const unbind = await bindStore(store, scene);
    expect(states.at(-1)?.labelSet).toBe('walker');
    store.getState().applyPreset('openView');
    expect(states.at(-1)?.labelSet).toBe('unfinished');
    store.getState().applyPreset('walkerView');
    expect(states.at(-1)?.labelSet).toBe('walker');
    store.getState().applyPreset('real');
    expect(states.at(-1)?.labelSet).toBe('unfinished');
    unbind();
  });

  it('scrubs the shell reveal in the first chapter and eases a plain toggle', async () => {
    const store = createHumanoidRobotStore();
    const { scene, states } = targets();
    const unbind = await bindStore(store, scene);
    store.getState().setPhase(MID_REVEAL_S);
    const revealing = states.at(-1)?.shell;
    expect(revealing?.instant).toBe(true);
    expect(revealing?.share).toBeGreaterThan(0);
    expect(revealing?.share).toBeLessThan(1);
    store.getState().setPhase(REVEAL.doneBy);
    expect(states.at(-1)?.shell.share).toBe(0);
    store.getState().applyPreset('walk');
    expect(states.at(-1)?.shell).toEqual({ share: 1, instant: false });
    unbind();
  });
});
