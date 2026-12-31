import { CanvasSurface } from '@core/ui/canvasSurface';
import type { Painter } from '@core/ui/canvasSurface';

export type FittedSurface = Pick<CanvasSurface, 'paint' | 'dispose'>;

export function fitToShownHeight(canvas: HTMLCanvasElement): FittedSurface {
  const surface = new CanvasSurface(canvas);
  let shownHeight = 0;
  let latest: Painter = () => {};
  const paint = (painter: Painter): void => {
    latest = painter;
    surface.paint((context, frame) => {
      const height = shownHeight || frame.height;
      context.scale(1, frame.height / height);
      painter(context, { ...frame, height });
    });
  };
  const sizing = new ResizeObserver((entries) => {
    shownHeight = entries.at(-1)?.contentRect.height ?? shownHeight;
    paint(latest);
  });
  sizing.observe(canvas);
  return {
    paint,
    dispose: () => {
      sizing.disconnect();
      surface.dispose();
    },
  };
}
