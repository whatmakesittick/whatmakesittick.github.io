import type { Disposer } from '@core/ui/disposers';
import { html, setAttributes, svg } from '@core/ui/dom';
import { watchShallow } from '@core/ui/subscribe';
import type { Vec2 } from '../ids';
import { CYCLE, DEEPEST_NT, MOMENT_UNITS, dropAt, secondsAt, traceOf } from '../model';
import { isSouth } from '../state';
import type { AuroraStore } from '../state';

const SIZE = { width: 160, height: 72 } as const;
const ROOM = { side: 6, top: 14, bottom: 12 } as const;
const START_S = secondsAt(0);
const END_S = secondsAt(CYCLE);
const DECIMALS = 2;

export function placeOnTrace([seconds, nanotesla]: Vec2): Vec2 {
  const across = (seconds - START_S) / (END_S - START_S);
  const down = nanotesla / DEEPEST_NT;
  return [
    ROOM.side + across * (SIZE.width - 2 * ROOM.side),
    ROOM.top + down * (SIZE.height - ROOM.top - ROOM.bottom),
  ];
}

function drawn(points: readonly Vec2[]): string {
  const places = points.map((point) =>
    placeOnTrace(point)
      .map((value) => value.toFixed(DECIMALS))
      .join(' '),
  );
  return `M${places.join('L')}`;
}

function uprightAt(unit: number, name: string): SVGPathElement {
  const [across] = placeOnTrace([secondsAt(unit), 0]);
  return svg('path', { class: `magnet-trace__${name}`, d: `M${across} 0V${SIZE.height}` });
}

export function mountMagnetTrace(host: HTMLElement, store: AuroraStore): Disposer {
  const traces = { south: traceOf(true), north: traceOf(false) };
  const whole = svg('path', { class: 'magnet-trace__night' });
  const past = svg('path', { class: 'magnet-trace__past' });
  const now = svg('path', { class: 'magnet-trace__now' });
  const moments = svg('g', {}, [
    uprightAt(MOMENT_UNITS.snap, 'snap'),
    uprightAt(MOMENT_UNITS.breakup, 'breakup'),
  ]);
  const picture = svg(
    'svg',
    { viewBox: `0 0 ${SIZE.width} ${SIZE.height}`, preserveAspectRatio: 'none' },
    [moments, whole, past, now],
  );
  const frame = html('div', { class: 'magnet-trace', 'aria-hidden': 'true' }, [picture]);
  host.append(frame);
  const unwatch = watchShallow(
    store,
    ({ imf, phase }) => [imf, phase] as const,
    ([imf, phase]) => {
      const south = isSouth({ imf });
      const seconds = secondsAt(phase);
      const here: Vec2 = [seconds, dropAt(seconds, south)];
      const before = traces[imf].filter(([second]) => second < seconds);
      setAttributes(moments, { visibility: south ? undefined : 'hidden' });
      whole.setAttribute('d', drawn(traces[imf]));
      past.setAttribute('d', drawn([...before, here]));
      now.setAttribute('d', `${drawn([here])}h0`);
    },
  );
  return () => {
    unwatch();
    frame.remove();
  };
}
