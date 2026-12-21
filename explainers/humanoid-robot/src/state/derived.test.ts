import { describe, expect, it } from 'vitest';
import { robotAt } from '../model/robot';
import { FIT_KEYS } from '../model/phases';
import { REVEAL, shellRevealAt } from '../model/reveal';
import {
  createAssemblyState,
  createLiveReader,
  labelSetOf,
  sectionOf,
  writeAssemblyState,
} from './derived';
import type { AssemblySource } from './derived';
import { DEFAULT_VIEW } from './presets';

const SOURCE: AssemblySource = {
  phase: 5,
  playing: true,
  fit: 'clean',
  gait: 'gen2',
  grip: 'right',
  kneeBend: null,
  view: { ...DEFAULT_VIEW },
  reveal: false,
  focus: 'all',
};

describe('humanoid robot derived state', () => {
  it('reads the robot once per phase and choice', () => {
    const read = createLiveReader();
    const first = read(SOURCE);
    expect(read({ ...SOURCE })).toBe(first);
    expect(read({ ...SOURCE, gait: 'flat' })).not.toBe(first);
    expect(read({ ...SOURCE, kneeBend: 0.5 })).not.toBe(read(SOURCE));
    expect(read(SOURCE)).toEqual(
      robotAt(5, { fit: 'clean', gait: 'gen2', grip: 'right', kneeBend: null }),
    );
  });

  it('follows the reveal frame by frame, then eases to the shell toggle', () => {
    const middle = (REVEAL.holdUntil + REVEAL.doneBy) / 2;
    const revealing = createAssemblyState(
      { ...SOURCE, phase: middle, reveal: true, view: { ...DEFAULT_VIEW, shell: false } },
      'walkFollow',
    );
    expect(revealing.shell).toEqual({ share: shellRevealAt(middle), instant: true });
    const toggled = createAssemblyState({ ...SOURCE, phase: middle }, 'walkFollow');
    expect(toggled.shell).toEqual({ share: 1, instant: false });
  });

  it('closes the shell again for the fit and the wake while revealing', () => {
    const shellAt = (phase: number) =>
      createAssemblyState({ ...SOURCE, phase, reveal: true }, 'walkFollow').shell.share;
    expect(shellAt(REVEAL.doneBy + 1)).toBe(0);
    expect(shellAt(FIT_KEYS.crouched)).toBe(1);
    expect(shellAt(FIT_KEYS.flexStart)).toBe(1);
  });

  it('anchors the labels on the unfinished robot in the open and awakening views', () => {
    expect(labelSetOf('openBody')).toBe('unfinished');
    expect(labelSetOf('awakening')).toBe('unfinished');
    expect(labelSetOf('bayClose')).toBe('walker');
    expect(sectionOf('kneeSection')).toBe(true);
    expect(sectionOf('walkSide')).toBe(false);
  });

  it('writes the reading, the shell, the focus and a copy of the view into the buffer', () => {
    const state = createAssemblyState(SOURCE, 'walkFollow', undefined, 'dark');
    const shell = state.shell;
    const view = { ...DEFAULT_VIEW, shell: false, forces: true };
    const next = writeAssemblyState(
      state,
      { ...SOURCE, phase: 22, focus: 'linear', view },
      'awakening',
    );
    expect(next).toBe(state);
    expect(next.shell).toBe(shell);
    expect(next.shell).toEqual({ share: 0, instant: false });
    expect(next.view).not.toBe(view);
    expect(next.view.forces).toBe(true);
    expect(next).toMatchObject({
      phase: 22,
      focus: 'linear',
      labelSet: 'unfinished',
      section: false,
      scheme: 'dark',
    });
    expect(next.reading.seconds).toBe(22);
  });
});
