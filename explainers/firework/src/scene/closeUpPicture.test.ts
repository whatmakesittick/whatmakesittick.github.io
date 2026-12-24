import { Color, Scene, Vector4 } from 'three';
import type { PerspectiveCamera } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SceneShell } from '@core/scene/shell';
import { CLOSE_UP } from '../theme';
import type { CloseUpSubject } from './assembly';
import { CloseUpPicture } from './closeUpPicture';

const WIDTH = 150;
const BUFFER = { width: 1924, height: 1932 };
const NIGHT = new Color('#020308');

interface Drawing {
  viewport: number[];
  scissor: number[];
  clipped: boolean;
  ground: string;
  alone: boolean;
  mood: string;
  aspect: number;
}

function setUp({ software = false, ratio = 2, buffer = BUFFER } = {}) {
  const drawings: Drawing[] = [];
  const order: string[] = [];
  const scene = new Scene();
  scene.background = NIGHT;
  const now = { viewport: new Vector4(0, 0, 962, 966), scissor: new Vector4(), clipped: false };
  const seen = { alone: false, mood: 'night', look: 'heart,0,1,1' };
  const renderer = {
    domElement: buffer,
    getPixelRatio: () => ratio,
    getViewport: (into: Vector4) => into.copy(now.viewport),
    setViewport: (...at: [Vector4] | [number, number, number, number]) =>
      typeof at[0] === 'number'
        ? now.viewport.set(...(at as [number, number, number, number]))
        : now.viewport.copy(at[0]),
    setScissor: (...at: [number, number, number, number]) => now.scissor.set(...at),
    setScissorTest: (on: boolean) => (now.clipped = on),
    render: (_scene: Scene, camera: PerspectiveCamera) => {
      order.push('render');
      drawings.push({
        viewport: now.viewport.toArray(),
        scissor: now.scissor.toArray(),
        clipped: now.clipped,
        ground: `#${(scene.background as Color).getHexString()}`,
        alone: seen.alone,
        mood: seen.mood,
        aspect: camera.aspect,
      });
    },
  };
  const drawImage = vi.fn((..._args: unknown[]) => void order.push('copy'));
  const canvas = { width: 300, height: 150, getContext: () => ({ drawImage }) };
  const light = {
    show: () => {},
    restore: () => {},
    asIn: (view: string, run: () => void) => {
      seen.mood = view;
      run();
      seen.mood = 'night';
    },
  };
  const subject: CloseUpSubject = {
    look: () => seen.look,
    showAlone: (draw) => {
      seen.alone = true;
      draw();
      seen.alone = false;
    },
  };
  const shell = { scene, viewport: { renderer, quality: { software } } };
  const picture = new CloseUpPicture(
    shell as unknown as SceneShell,
    light,
    canvas as unknown as HTMLCanvasElement,
  );
  return { picture, subject, seen, drawings, drawImage, canvas, renderer, scene, now, order };
}

describe('the picture of the shell', () => {
  beforeEach(() => vi.stubGlobal('devicePixelRatio', 2));

  it('draws the shell alone, on its own ground and in the light of the table', () => {
    const { picture, subject, drawings } = setUp();
    expect(picture.refresh(subject, WIDTH)).toBe(true);
    expect(drawings).toEqual([
      {
        viewport: [0, 0, WIDTH, WIDTH],
        scissor: [0, 0, WIDTH, WIDTH],
        clipped: true,
        ground: CLOSE_UP.ground,
        alone: true,
        mood: 'bench',
        aspect: 1,
      },
    ]);
  });

  it('copies the corner it has drawn before anything else is drawn', () => {
    const { picture, subject, drawImage, canvas, renderer, order } = setUp();
    picture.refresh(subject, WIDTH);
    const side = WIDTH * 2;
    expect(order).toEqual(['render', 'copy']);
    expect(canvas).toMatchObject({ width: side, height: side });
    const corner = [0, BUFFER.height - side, side, side];
    expect(drawImage).toHaveBeenCalledWith(renderer.domElement, ...corner, 0, 0, side, side);
  });

  it('leaves the picture of the reader as it was', () => {
    const { picture, subject, scene, now } = setUp();
    picture.refresh(subject, WIDTH);
    expect(scene.background).toBe(NIGHT);
    expect(now.viewport.toArray()).toEqual([0, 0, 962, 966]);
    expect(now.clipped).toBe(false);
  });

  it('draws again only when the shell or the size of the card has changed', () => {
    const { picture, subject, seen, drawings } = setUp();
    picture.refresh(subject, WIDTH);
    expect(picture.refresh(subject, WIDTH)).toBe(false);
    seen.look = 'smiley,0,1,1';
    expect(picture.refresh(subject, WIDTH)).toBe(true);
    expect(picture.refresh(subject, WIDTH + 40)).toBe(true);
    expect(picture.refresh(subject, WIDTH + 40)).toBe(false);
    expect(drawings).toHaveLength(3);
  });

  it('waits for a card that has not been laid out', () => {
    const { picture, subject, drawings } = setUp();
    expect(picture.refresh(subject, 0)).toBe(false);
    expect(drawings).toEqual([]);
  });

  it('stays sharp on a plain screen and small on a software renderer', () => {
    vi.stubGlobal('devicePixelRatio', 1);
    const sharp = setUp({ ratio: 1 });
    sharp.picture.refresh(sharp.subject, WIDTH);
    expect(sharp.canvas.width).toBe(WIDTH * 2);
    const slow = setUp({ ratio: 0.5, software: true });
    slow.picture.refresh(slow.subject, WIDTH);
    expect(slow.canvas.width).toBe(WIDTH / 2);
  });

  it('never asks for more than the drawing buffer holds', () => {
    const { picture, subject, canvas, drawings } = setUp({ buffer: { width: 640, height: 200 } });
    picture.refresh(subject, WIDTH);
    expect(canvas.width).toBe(200);
    expect(drawings[0].viewport).toEqual([0, 0, 100, 100]);
  });
});
