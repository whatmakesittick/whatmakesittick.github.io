import { describe, expect, it, vi } from 'vitest';
import { Vector3 } from 'three';
import type { AssemblyState, LabelSet } from '../ids';
import { createAssemblyState, createHumanoidRobotStore } from '../state';
import { HumanoidRobotController, STORY_VARIANT, storyShot } from './controller';
import type { HumanoidRobotControllerDependencies } from './controller';

vi.mock('./assembly', async () => {
  const { Box3, Group, Object3D, Vector3: Point } = await import('three');
  const box = new Box3(new Point(-0.4, 0, -0.4), new Point(0.4, 1.8, 0.4));
  let state: AssemblyState | null = null;
  const sets: Record<LabelSet, Map<string, InstanceType<typeof Object3D>>> = {
    walker: new Map([['battery', new Object3D()]]),
    unfinished: new Map([['battery', new Object3D()]]),
  };
  return {
    createAssembly: (_resources: unknown, initial: AssemblyState) =>
      (function* () {
        state = initial;
        yield;
        return {
          root: new Group(),
          setState: (next: AssemblyState) => (state = next),
          update: () => false,
          labelAnchors: () => sets[state?.labelSet ?? 'walker'],
          anchor: () => new Object3D(),
          region: () => box.clone(),
          chaseTarget: () => ({ position: [0, 0, 0], heading: 0 }),
          floorAt: () => 0,
          dispose: () => {},
        };
      })(),
  };
});

function fakeShell() {
  const controls = {
    target: new Vector3(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    maxPolarAngle: 0,
  };
  const shell = {
    scene: { add: vi.fn() },
    materials: {},
    textures: {},
    labels: { attach: vi.fn() },
    rig: {
      camera: { position: new Vector3(0, 1, 4) },
      controls,
      onChange: vi.fn(() => () => {}),
      setBounds: vi.fn(),
      framing: () => ({ vertical: 0.29, horizontal: 0.4 }),
      follow: vi.fn(),
      setDistanceLimits: vi.fn(),
      jumpTo: vi.fn(),
      tweenTo: vi.fn(),
    },
    viewport: { quality: { software: true } },
    invalidate: vi.fn(),
  };
  return shell as unknown as HumanoidRobotControllerDependencies & {
    labels: { attach: ReturnType<typeof vi.fn> };
  };
}

function stateFor(preset: 'body' | 'real', phase?: number): AssemblyState {
  const store = createHumanoidRobotStore();
  store.getState().applyPreset(preset);
  const camera = preset === 'body' ? 'walkFollow' : 'awakening';
  return createAssemblyState(
    { ...store.getState(), phase: phase ?? store.getState().phase },
    camera,
  );
}

function grab(shell: ReturnType<typeof fakeShell>): void {
  const calls = vi.mocked(shell.rig.controls.addEventListener).mock.calls;
  const start = calls.find(([type]) => type === 'start')?.[1] as () => void;
  start();
}

describe('humanoid robot controller', () => {
  it('attaches the labels again only when the label set changes', async () => {
    const shell = fakeShell();
    const controller = new HumanoidRobotController(shell);
    await controller.build(stateFor('body'));
    expect(shell.labels.attach).toHaveBeenCalledTimes(1);
    controller.setState(stateFor('body'));
    expect(shell.labels.attach).toHaveBeenCalledTimes(1);
    controller.setState(stateFor('real'));
    expect(shell.labels.attach).toHaveBeenCalledTimes(2);
    controller.dispose();
  });

  it('picks the walk, the pair, the bay and the wake shots along the story', () => {
    expect(storyShot(2)[1]).toBe('walkFollow');
    expect(storyShot(10)).toEqual([expect.any(Number), 'awakening', 'pair']);
    expect(storyShot(14.2)[1]).toBe('bayClose');
    expect(storyShot(19)[2]).toBe('pair');
    expect(storyShot(25)).toEqual([expect.any(Number), 'awakening']);
  });

  it('glides along the story until the reader touches the camera', async () => {
    const shell = fakeShell();
    const controller = new HumanoidRobotController(shell);
    await controller.build(stateFor('body'));
    controller.views.frame('walkFollow', false, STORY_VARIANT);
    controller.setState(stateFor('body', 14.2));
    expect(shell.rig.tweenTo).toHaveBeenCalledTimes(1);
    expect(shell.rig.follow).toHaveBeenLastCalledWith(null, undefined);
    grab(shell);
    controller.setState(stateFor('body', 25));
    expect(shell.rig.tweenTo).toHaveBeenCalledTimes(1);
    controller.dispose();
  });

  it('keeps a chapter view still as the phase moves', async () => {
    const shell = fakeShell();
    const controller = new HumanoidRobotController(shell);
    await controller.build(stateFor('body'));
    controller.views.frame('walkFollow', false);
    controller.setState(stateFor('body', 25));
    expect(shell.rig.tweenTo).not.toHaveBeenCalled();
    controller.dispose();
  });

  it('follows the walker and holds the fixed views still', async () => {
    const shell = fakeShell();
    const controller = new HumanoidRobotController(shell);
    await controller.build(stateFor('body'));
    controller.views.frame('walkFollow', false);
    expect(shell.rig.follow).toHaveBeenLastCalledWith(expect.anything(), 'position');
    controller.views.frame('openBody', false);
    expect(shell.rig.follow).toHaveBeenLastCalledWith(null, undefined);
    controller.dispose();
  });
});
