import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Explainer, ExplainerStore, Playback } from '../explainer';
import { Performer } from './performer';
import type { Announcement } from './performer';

const PAGE = `
  <div data-choice="route"><button data-value="near">Near Ireland</button></div>
  <button class="chip" data-action="antennas" data-value="few">4 antennas</button>
  <div class="range-widget">
    <label for="aim">How far the beam leans</label>
    <input id="aim" type="range" data-control="aim" min="-55" max="55" step="5" value="0" />
  </div>
`;

const state = {
  preset: 'dish',
  play: vi.fn(),
  pause: vi.fn(),
  jumpToPhase: vi.fn(),
  applyPreset: vi.fn(),
};
const store = { getState: () => state } as unknown as ExplainerStore<Playback>;
const applyRoute = vi.fn();
const explainer = {
  dock: { choices: [{ id: 'route', apply: applyRoute }], toggles: [] },
} as unknown as Explainer<Playback>;

let announced: (string | undefined)[] = [];
let readers: Announcement[] = [];

function performer(): Performer<Playback> {
  return new Performer(document, store, explainer, {
    announce: (read: Announcement | undefined) => {
      announced.push(read?.());
      if (read) readers.push(read);
    },
    pace: () => 1,
  });
}

function slider(): HTMLInputElement {
  const input = document.querySelector<HTMLInputElement>('[data-control="aim"]');
  if (!input) throw new Error('No slider');
  return input;
}

describe('Performer', () => {
  beforeEach(() => {
    document.body.innerHTML = PAGE;
    announced = [];
    readers = [];
    vi.clearAllMocks();
  });

  it('presses a chapter button and says which one', async () => {
    const clicked = vi.fn();
    document.querySelector('.chip')?.addEventListener('click', clicked);
    await performer().perform([{ press: 'antennas', value: 'few' }], new AbortController().signal);
    expect(clicked).toHaveBeenCalledOnce();
    expect(announced).toEqual(['4 antennas', undefined]);
  });

  it('makes a choice of the dock through the explainer', async () => {
    await performer().perform([{ choose: 'route', value: 'near' }], new AbortController().signal);
    expect(applyRoute).toHaveBeenCalledWith(state, 'near');
    expect(announced[0]).toBe('Near Ireland');
  });

  it('drags a slider the way a reader would, with input events', async () => {
    const heard: string[] = [];
    slider().addEventListener('input', () => heard.push(slider().value));
    await performer().perform([{ drag: 'aim', to: 40, seconds: 0 }], new AbortController().signal);
    expect(heard).toEqual(['40']);
    expect(announced[0]).toBe('How far the beam leans: 0');
    expect(readers[0]()).toBe('How far the beam leans: 40');
  });

  it('drives the playback of the model', async () => {
    await performer().perform(
      [{ jump: 'up' }, { play: true }, { pause: true }, { reset: true }],
      new AbortController().signal,
    );
    expect(state.jumpToPhase).toHaveBeenCalledWith('up');
    expect(state.play).toHaveBeenCalledOnce();
    expect(state.pause).toHaveBeenCalledOnce();
    expect(state.applyPreset).toHaveBeenCalledWith('dish');
  });

  it('skips controls the page does not have', async () => {
    await performer().perform(
      [
        { press: 'missing', value: 'x' },
        { drag: 'missing', to: 1 },
        { choose: 'missing', value: 'x' },
      ],
      new AbortController().signal,
    );
    expect(announced).toEqual([undefined]);
  });

  it('repeats its steps until it is told to stop', async () => {
    const run = new AbortController();
    const clicked = vi.fn(() => {
      if (clicked.mock.calls.length === 3) run.abort();
    });
    document.querySelector('.chip')?.addEventListener('click', clicked);
    await performer().perform(
      [{ press: 'antennas', value: 'few' }, { wait: 0.001 }],
      run.signal,
      true,
    );
    expect(clicked).toHaveBeenCalledTimes(3);
  });

  it('does nothing once it was stopped', async () => {
    const run = new AbortController();
    run.abort();
    await performer().perform([{ play: true }], run.signal);
    expect(state.play).not.toHaveBeenCalled();
    expect(announced).toEqual([]);
  });
});
