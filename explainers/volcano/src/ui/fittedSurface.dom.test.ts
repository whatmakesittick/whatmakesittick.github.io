import { afterEach, describe, expect, it, vi } from 'vitest';
import { CanvasSurface } from '@core/ui/canvasSurface';
import { fitToShownHeight } from './fittedSurface';

const FRAME = { width: 320, height: 220, ratio: 1, fontFamily: 'serif' } as const;

describe('a drawing in a canvas of another height', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('is laid out for the height on the page and painted again when that changes', () => {
    let tell: ResizeObserverCallback = () => {};
    const scale = vi.fn();
    const context = { scale } as unknown as CanvasRenderingContext2D;
    vi.spyOn(CanvasSurface.prototype, 'paint').mockImplementation((painter) =>
      painter(context, FRAME),
    );
    const canvas = document.createElement('canvas');
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: ResizeObserverCallback) {
          tell = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    const surface = fitToShownHeight(canvas);
    const painter = vi.fn();
    surface.paint(painter);
    expect(painter).toHaveBeenLastCalledWith(context, FRAME);
    tell([{ contentRect: { height: 110 } } as ResizeObserverEntry], {} as ResizeObserver);
    expect(painter).toHaveBeenLastCalledWith(context, { ...FRAME, height: 110 });
    expect(scale).toHaveBeenLastCalledWith(1, 2);
    surface.dispose();
  });
});
