import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CAMERA_VIEW_IDS } from '../ids';
import type { CameraView } from '../ids';
import { createAssemblyState, createFireworkStore } from '../state';
import type { CloseUpSubject } from './assembly';
import { CARD_FADE_S, CloseUp } from './closeUp';
import type { ShownPicture } from './presentLabels';

const FRAME_S = 0.02;
const PICTURE_WIDTH = 150;

const state = createAssemblyState(createFireworkStore().getState());

describe('the shell in the card', () => {
  const card = { fade: vi.fn<(opacity: number) => void>(), pictureWidth: PICTURE_WIDTH };
  const picture = { refresh: vi.fn<() => boolean>() };
  const subject = {} as CloseUpSubject;
  let closeUp: CloseUp;

  beforeEach(() => {
    vi.clearAllMocks();
    picture.refresh.mockReturnValue(false);
    closeUp = new CloseUp(card, picture, false);
  });

  function pictureOf(view: CameraView, closed = 0): ShownPicture {
    return { view, state, shape: 'tall', small: false, closed };
  }

  function look(view: CameraView, closed = 0): boolean {
    return closeUp.update(pictureOf(view, closed), subject, FRAME_S);
  }

  function opacity(): number | undefined {
    return card.fade.mock.lastCall?.[0];
  }

  it('shows only in the view of the last chapter', () => {
    CAMERA_VIEW_IDS.forEach((view) => {
      look(view, 1);
      look(view);
      expect(opacity()).toBe(view === 'pair' ? 1 : 0);
    });
  });

  it('follows the curtain and never shows in front of it', () => {
    look('ride', 0.5);
    look('pair', 1);
    expect(opacity()).toBe(0);
    look('pair', 0.7);
    expect(opacity()).toBeCloseTo(0.3);
    look('pair', 0.1);
    expect(opacity()).toBeCloseTo(0.9);
    expect(look('pair')).toBe(false);
    expect(opacity()).toBe(1);
  });

  it('leaves no ghost behind after a cut to another view', () => {
    look('pair', 1);
    look('pair');
    look('pair', 0.6);
    expect(opacity()).toBeCloseTo(0.4);
    look('ride', 1);
    look('ride', 0.8);
    expect(opacity()).toBe(0);
    expect(look('ride')).toBe(false);
    expect(opacity()).toBe(0);
  });

  it('fades softly when the camera glides from view to view', () => {
    look('skyWide');
    expect(look('pair')).toBe(true);
    expect(opacity()).toBeCloseTo(FRAME_S / CARD_FADE_S);
    for (let time = 0; time < CARD_FADE_S; time += FRAME_S) look('pair');
    expect(opacity()).toBe(1);
    expect(look('pair')).toBe(false);
  });

  it('does not fade for a reader who asked for less motion', () => {
    closeUp = new CloseUp(card, picture, true);
    expect(look('pair')).toBe(false);
    expect(opacity()).toBe(1);
    look('skyWide');
    expect(opacity()).toBe(0);
  });

  it('draws the picture only while the card can be seen', () => {
    look('skyWide');
    expect(picture.refresh).not.toHaveBeenCalled();
    look('pair', 1);
    expect(picture.refresh).toHaveBeenLastCalledWith(subject, PICTURE_WIDTH);
    look('ride', 1);
    expect(picture.refresh).toHaveBeenCalledOnce();
  });

  it('asks for a frame after every new picture, and rests when nothing changes', () => {
    look('pair', 1);
    picture.refresh.mockReturnValueOnce(true);
    expect(look('pair')).toBe(true);
    expect(look('pair')).toBe(false);
  });

  it('waits until there is a shell to show', () => {
    expect(closeUp.update(null, subject, FRAME_S)).toBe(false);
    expect(closeUp.update(pictureOf('pair'), null, FRAME_S)).toBe(false);
    expect(card.fade).not.toHaveBeenCalled();
  });
});
