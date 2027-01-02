import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PerspectiveCamera } from 'three';
import type { Mesh, Scene, WebGLRenderer , Vector2 } from 'three';
import type { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { initI18n } from '@core/i18n';
import { plainContext, stateOf } from '../things.testkit';
import { WindLadder } from './ladder';

const WIDE_PX = 1200;
const NARROW_PX = 300;

describe('the arrows beside the storm', () => {
  let ladder: WindLadder;

  const seenFrom = (awayM: number, widthPx: number) => {
    ladder = new WindLadder(plainContext());
    ladder.take(stateOf({ preset: 'storm' }));
    const camera = new PerspectiveCamera(40, 1, 1, 200_000);
    camera.position.set(0, 300, awayM);
    camera.updateMatrixWorld();
    const renderer = {
      getRenderTarget: () => ({ width: widthPx, height: widthPx }),
      getSize: (size: Vector2) => size.set(widthPx, widthPx),
    };
    const [arrows] = ladder.root.children as Mesh[];
    arrows.onBeforeRender(
      renderer as unknown as WebGLRenderer,
      null as unknown as Scene,
      camera,
      arrows.geometry,
      null as never,
      null as never,
    );
    return ladder.root.children.filter((child): child is CSS2DObject => 'element' in child);
  };

  beforeAll(() =>
    initI18n({ en: () => Promise.resolve({ units: { kilometres: '{{value}} km' } }) }),
  );
  afterEach(() => ladder.dispose());

  it('name their heights once the camera has arrived', () => {
    const numbers = seenFrom(50_000, WIDE_PX);
    expect(numbers.map(({ element }) => element.textContent)).toEqual(['2 km', '4 km', '6 km']);
    expect(numbers.every(({ visible }) => visible)).toBe(true);
  });

  it('stay away while the camera is still near the tornado', () => {
    expect(seenFrom(2000, WIDE_PX).some(({ visible }) => visible)).toBe(false);
  });

  it('write to the other side of the pole where the edge of the picture is near', () => {
    expect(seenFrom(50_000, WIDE_PX)[0].center.x).toBe(1);
    ladder.dispose();
    expect(seenFrom(50_000, NARROW_PX / 2)[0].center.x).toBe(0);
  });
});
