import { clamp } from '@core/math';
import type { Disposer } from '@core/ui/disposers';
import { html, setAttributes, svg } from '@core/ui/dom';
import { watchShallow } from '@core/ui/subscribe';
import { daylight } from '../model';
import { seenSun } from '../state';
import type { EclipseStore, EclipseStoreState } from '../state';
import { SPACE, SUN } from '../theme';
import { skyColour } from './sky';

const SIZE = 100;
const MIDDLE = SIZE / 2;
export const SUN_RADIUS = 26;
const CORONA_RADIUS = MIDDLE;
const CORONA_STOPS = [
  [SUN_RADIUS / CORONA_RADIUS, 0.95],
  [0.62, 0.55],
  [0.78, 0.18],
  [1, 0],
] as const;
const LAST_LIGHT = { from: 0.999, full: 0.9998, reach: 9 } as const;
const LAST_LIGHT_STOPS = [
  [0, 1],
  [0.22, 0.95],
  [0.4, 0.35],
  [1, 0],
] as const;
const CORONA_BESIDE_THE_LIGHT = 0.6;
const HORIZON_Y = 62;
const NIGHT = { sky: '#626c79', ground: '#2b3037', line: '#9aa3ae' } as const;

let pictures = 0;

function lastLight(covered: number, dark: boolean): number {
  return dark ? 0 : clamp((covered - LAST_LIGHT.from) / (LAST_LIGHT.full - LAST_LIGHT.from), 0, 1);
}

function selectSun(state: EclipseStoreState) {
  const { kind, offset, ratio, covered, dark, eyes } = seenSun(state);
  return [...offset, ratio, covered, dark, eyes === 'set', kind === 'total'] as const;
}

function glow(
  id: string,
  color: string,
  stops: readonly (readonly [offset: number, opacity: number])[],
): SVGRadialGradientElement {
  return svg(
    'radialGradient',
    { id },
    stops.map(([offset, opacity]) =>
      svg('stop', { offset, 'stop-color': color, 'stop-opacity': opacity }),
    ),
  );
}

export function mountSunPicture(host: HTMLElement, store: EclipseStore): Disposer {
  pictures += 1;
  const [coronaId, sparkId] = ['corona', 'spark'].map((name) => `eclipse-${name}-${pictures}`);
  const sky = svg('rect', { width: SIZE, height: SIZE });
  const corona = svg('circle', {
    cx: MIDDLE,
    cy: MIDDLE,
    r: CORONA_RADIUS,
    fill: `url(#${coronaId})`,
  });
  const sun = svg('circle', { cx: MIDDLE, cy: MIDDLE, r: SUN_RADIUS, fill: SPACE.sunLine });
  const moon = svg('circle', { fill: SUN.moon });
  const spark = svg('circle', {
    'data-sun': 'last',
    r: LAST_LIGHT.reach,
    fill: `url(#${sparkId})`,
  });
  const above = svg('g', { 'data-sun': 'up' }, [corona, sun, moon, spark]);
  const below = svg('g', { 'data-sun': 'down' }, [
    svg('rect', { y: HORIZON_Y, width: SIZE, height: SIZE - HORIZON_Y, fill: NIGHT.ground }),
    svg('path', { d: `M0 ${HORIZON_Y}H${SIZE}`, stroke: NIGHT.line }),
  ]);
  const picture = svg('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, 'aria-hidden': 'true' }, [
    svg('defs', {}, [
      glow(coronaId, SUN.corona, CORONA_STOPS),
      glow(sparkId, SUN.bead, LAST_LIGHT_STOPS),
    ]),
    sky,
    above,
    below,
  ]);
  const frame = html('div', { class: 'sun-picture' }, [picture]);
  host.append(frame);
  const unwatch = watchShallow(
    store,
    selectSun,
    ([right, up, ratio, covered, dark, isDown, total]) => {
      const last = lastLight(covered, dark);
      const glowing = total ? last * CORONA_BESIDE_THE_LIGHT : 0;
      sky.setAttribute('fill', isDown ? NIGHT.sky : skyColour(daylight(dark ? 1 : covered)));
      above.style.display = isDown ? 'none' : '';
      below.style.display = isDown ? '' : 'none';
      corona.setAttribute('opacity', `${dark ? 1 : glowing}`);
      setAttributes(moon, {
        cx: MIDDLE + right * SUN_RADIUS,
        cy: MIDDLE - up * SUN_RADIUS,
        r: ratio * SUN_RADIUS,
      });
      const away = Math.hypot(right, up) || 1;
      const [x, y] = [MIDDLE - (right / away) * SUN_RADIUS, MIDDLE + (up / away) * SUN_RADIUS];
      setAttributes(spark, { opacity: last, transform: `translate(${x} ${y})` });
    },
  );
  return () => {
    unwatch();
    frame.remove();
  };
}
