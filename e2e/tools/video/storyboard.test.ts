import { describe, expect, it } from 'vitest';
import { cameraState, frameCount, parseScript, timeShots, totalFrames } from './storyboard.ts';
import type { Speech } from './storyboard.ts';

const FPS = 60;
const SHORT_LEAD = 0.12;
const SHORT_TAIL = 0.22;

function script(shots: unknown[], format = 'short') {
  return parseScript({ slug: 'engine', format, shots });
}

function spoken(seconds: number): Speech {
  return { file: 'take.mp3', seconds, words: [] };
}

describe('parseScript', () => {
  it('fills the defaults of a shot', () => {
    const [shot] = script([{ id: 'open', seconds: 2 }]).shots;
    expect(shot.move).toBeUndefined();
    expect(shot.camera).toEqual({ orbit: 0, tilt: 0, zoom: 1, rise: 0 });
  });

  it('rejects a shot id used twice', () => {
    expect(() =>
      script([
        { id: 'open', seconds: 1 },
        { id: 'open', seconds: 1 },
      ]),
    ).toThrow('used twice');
  });

  it('rejects a shot with neither a length nor a line', () => {
    expect(() => script([{ id: 'open' }])).toThrow('needs seconds or a line');
  });

  it('rejects a shot that both scrubs and plays', () => {
    expect(() => script([{ id: 'open', seconds: 1, phase: [0, 90], speed: 30 }])).toThrow(
      'a phase and a speed',
    );
  });

  it('rejects a shot that would inherit the highlight of the shot before', () => {
    const lit = { id: 'lit', seconds: 1, preset: 'strokes', highlight: ['piston'] };
    expect(() => script([lit, { id: 'next', seconds: 1, preset: 'strokes' }])).toThrow(
      'give it a highlight too',
    );
    expect(() => script([lit, { id: 'next', seconds: 1 }])).toThrow('give it a highlight too');
  });

  it('lets the highlight change with the preset or be given again', () => {
    const lit = { id: 'lit', seconds: 1, preset: 'strokes', highlight: ['piston'] };
    expect(() => script([lit, { id: 'next', seconds: 1, preset: 'crank' }])).not.toThrow();
    expect(() =>
      script([lit, { id: 'next', seconds: 1, preset: 'strokes', highlight: [] }]),
    ).not.toThrow();
  });

  it('rejects a language the site does not ship', () => {
    expect(() => parseScript({ slug: 'engine', language: 'xx', shots: [] })).toThrow();
  });
});

describe('timeShots', () => {
  it('makes a spoken shot as long as its line with the pauses around it', () => {
    const storyboard = timeShots(
      script([{ id: 'open', say: 'Hello.' }]),
      new Map([['open', spoken(2)]]),
      FPS,
    );
    expect(storyboard.shots[0].seconds).toBeCloseTo(SHORT_LEAD + 2 + SHORT_TAIL);
    expect(storyboard.shots[0].cue?.start).toBeCloseTo(SHORT_LEAD);
  });

  it('keeps a longer length the shot asks for', () => {
    const storyboard = timeShots(
      script([{ id: 'open', say: 'Hello.', seconds: 9 }]),
      new Map([['open', spoken(2)]]),
      FPS,
    );
    expect(storyboard.shots[0].seconds).toBe(9);
  });

  it('starts every shot on a frame boundary after the one before', () => {
    const storyboard = timeShots(
      script([
        { id: 'one', seconds: 1.004 },
        { id: 'two', seconds: 2 },
      ]),
      new Map(),
      FPS,
    );
    expect(storyboard.shots[1].start).toBe(frameCount(1.004, FPS) / FPS);
    expect(totalFrames(storyboard)).toBe(frameCount(1.004, FPS) + 2 * FPS);
  });

  it('leaves a silent shot without a cue', () => {
    const storyboard = timeShots(script([{ id: 'open', seconds: 1 }]), new Map(), FPS);
    expect(storyboard.shots[0].cue).toBeNull();
  });
});

describe('cameraState', () => {
  const storyboard = timeShots(
    script([
      { id: 'one', seconds: 1 },
      {
        id: 'two',
        seconds: 2,
        move: 1,
        phase: [100, 300],
        camera: { orbit: [-10, 10], zoom: [1, 2] },
      },
    ]),
    new Map(),
    FPS,
  );
  const [one, two] = storyboard.shots;
  const lastFrame = two.frames - 1;

  it('cuts straight to a shot without a move', () => {
    expect(cameraState(one, 0, FPS).blend).toBe(1);
  });

  it('eases a move in over its length', () => {
    expect(cameraState(two, 0, FPS).blend).toBeLessThan(0.01);
    expect(cameraState(two, FPS / 2 - 1, FPS).blend).toBeCloseTo(0.5);
    expect(cameraState(two, FPS, FPS).blend).toBe(1);
  });

  it('drifts the camera and scrubs the phase from end to end', () => {
    expect(cameraState(two, 0, FPS)).toMatchObject({ orbit: -10, zoom: 1, phase: 100 });
    expect(cameraState(two, lastFrame, FPS)).toMatchObject({
      orbit: 10,
      zoom: 2,
      phase: 300,
    });
  });

  it('leaves the phase alone in a shot that plays', () => {
    expect(cameraState(one, 0, FPS).phase).toBeNull();
  });
});
