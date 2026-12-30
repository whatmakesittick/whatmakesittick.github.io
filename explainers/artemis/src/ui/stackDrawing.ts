import type { Disposer } from '@core/ui/disposers';
import { setAttributes, svg } from '@core/ui/dom';
import { watchShallow } from '@core/ui/subscribe';
import type { MassReading } from '../ids';
import { hollowRadius } from '../model';
import { liveMass, liveSeconds } from '../state';
import type { ArtemisStore } from '../state';
import { THEME } from '../theme';
import {
  DRAWING,
  HARDWARE,
  OUTLINES,
  STACK_PIECES,
  TANKS,
  levelOf,
  solidOutline,
  tankOutline,
} from './stackShapes';
import type { StackPiece, Tank } from './stackShapes';

const GONE_CLASS = 'stack__piece--gone';

interface Level {
  readonly tank: Tank;
  readonly fill: SVGRectElement;
}

interface Drawing {
  readonly graphic: SVGSVGElement;
  readonly pieces: Readonly<Record<StackPiece, SVGGElement>>;
  readonly levels: readonly Level[];
  readonly solid: SVGPathElement;
}

let drawings = 0;

function drawTank(tank: Tank, clip: string): readonly [group: SVGGElement, level: Level] {
  const shape = tankOutline(tank);
  const fill = svg('rect', { width: DRAWING.width, fill: tank.color });
  const group = svg('g', { class: 'stack__tank' }, [
    svg('clipPath', { id: clip }, [svg('path', { d: shape })]),
    svg('g', { 'clip-path': `url(#${clip})` }, [fill]),
    svg('path', { class: 'stack__wall', d: shape }),
  ]);
  return [group, { tank, fill }];
}

function createDrawing(): Drawing {
  drawings += 1;
  const levels: Level[] = [];
  const solid = svg('path', { class: 'stack__solid', fill: THEME.solid });
  const inside = (piece: StackPiece): SVGElement[] => {
    if (piece === 'boosters') return [solid];
    return TANKS.filter((tank) => tank.piece === piece).map((tank) => {
      const [group, level] = drawTank(tank, `stack-${drawings}-${levels.length}`);
      levels.push(level);
      return group;
    });
  };
  const pieces = Object.fromEntries(
    STACK_PIECES.map((id) => [
      id,
      svg('g', { class: 'stack__piece', 'data-piece': id }, [
        svg('path', { class: 'stack__hull', d: OUTLINES[id] }),
        ...inside(id),
      ]),
    ]),
  ) as Record<StackPiece, SVGGElement>;
  const graphic = svg(
    'svg',
    {
      class: 'stack',
      viewBox: `0 0 ${DRAWING.width} ${DRAWING.height}`,
      width: DRAWING.width,
      height: DRAWING.height,
      'aria-hidden': 'true',
      focusable: 'false',
    },
    STACK_PIECES.map((id) => pieces[id]),
  );
  return { graphic, pieces, levels, solid };
}

function show({ pieces, levels, solid }: Drawing, { parts }: MassReading, hollow: number): void {
  STACK_PIECES.forEach((id) => pieces[id].classList.toggle(GONE_CLASS, parts[HARDWARE[id]] === 0));
  levels.forEach(({ tank, fill }) => setAttributes(fill, levelOf(tank, parts)));
  setAttributes(solid, { d: solidOutline(hollow) });
}

export function mountStack(host: HTMLElement, store: ArtemisStore): Disposer {
  const drawing = createDrawing();
  host.append(drawing.graphic);
  const stopWatching = watchShallow(
    store,
    (state) => [liveMass(state), hollowRadius(liveSeconds(state))] as const,
    ([mass, hollow]) => show(drawing, mass, hollow),
  );
  return () => {
    stopWatching();
    drawing.graphic.remove();
  };
}
