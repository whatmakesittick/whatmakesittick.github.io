import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { html, setText, svg } from '@core/ui/dom';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { watch, watchLocalized, watchShallow } from '@core/ui/subscribe';
import type { FlightReading } from '../ids';
import { STATIONS } from '../model';
import { liveReading } from '../state';
import type { AirTaxiStore, AirTaxiStoreState } from '../state';
import { THEME } from '../theme';
import { percentOf } from './format';
import {
  DISC_RADIUS,
  DISC_SPOTS,
  HUB_RADIUS,
  RING_RADIUS,
  crossPath,
  fuselagePath,
  loadRadius,
  nacellePath,
  planViewBox,
  tailPath,
  wingPath,
} from './propellerPlan';
import type { DiscSpot } from './propellerPlan';
import { propellerLoads, propellersCarry, workingCount } from './reading';
import { createRingSpin } from './ringSpin';

interface DiscMark {
  group: SVGGElement;
  load: SVGCircleElement;
  ring: SVGCircleElement;
}

const RING_PATH_LENGTH = 100;
const WING_LIFT_OPACITY = 0.5;
const OPACITY_PRECISION = 100;
const STOPPED_ATTRIBUTE = 'data-stopped';

const PALETTE: Readonly<Record<string, string>> = {
  '--prop-lift': THEME.propLift,
  '--wing-lift': THEME.wingLift,
  '--prop-stopped': THEME.shortfall,
};

function setChanged(element: Element, name: string, value: string | number): void {
  const text = String(value);
  if (element.getAttribute(name) !== text) element.setAttribute(name, text);
}

function createDisc({ station, cx, cy }: DiscSpot): DiscMark {
  const load = svg('circle', { class: 'propeller-map__load', r: 0 });
  const ring = svg('circle', {
    class: 'propeller-map__ring',
    r: RING_RADIUS,
    pathLength: RING_PATH_LENGTH,
  });
  const group = svg(
    'g',
    {
      class: 'propeller-map__disc',
      'data-station': station,
      transform: `translate(${cx} ${cy})`,
    },
    [
      svg('circle', { class: 'propeller-map__swept', r: DISC_RADIUS }),
      load,
      ring,
      svg('circle', { class: 'propeller-map__hub', r: HUB_RADIUS }),
      svg('path', { class: 'propeller-map__cross', d: crossPath() }),
    ],
  );
  return { group, load, ring };
}

function createAirframe(): { airframe: SVGGElement; wingLift: SVGPathElement } {
  const wing = wingPath();
  const wingLift = svg('path', { class: 'propeller-map__wing-lift', d: wing, 'fill-opacity': 0 });
  const airframe = svg('g', { class: 'propeller-map__airframe', 'aria-hidden': 'true' }, [
    svg('path', { class: 'propeller-map__wing', d: wing }),
    wingLift,
    svg('path', { class: 'propeller-map__nacelles', d: nacellePath() }),
    svg('path', { class: 'propeller-map__tail', d: tailPath() }),
    svg('path', { class: 'propeller-map__fuselage', d: fuselagePath() }),
  ]);
  return { airframe, wingLift };
}

function createGraphic() {
  const discs = DISC_SPOTS.map(createDisc);
  const { airframe, wingLift } = createAirframe();
  const graphic = svg(
    'svg',
    { class: 'propeller-map__plan', viewBox: planViewBox(), role: 'img' },
    [airframe, ...discs.map(({ group }) => group)],
  );
  Object.entries(PALETTE).forEach(([name, color]) => graphic.style.setProperty(name, color));
  return { graphic, discs, wingLift };
}

function wingOpacity(wingShare: number): string {
  return String(Math.round(wingShare * WING_LIFT_OPACITY * OPACITY_PRECISION) / OPACITY_PRECISION);
}

function showFlight(
  discs: readonly DiscMark[],
  wingLift: Element,
  reading: FlightReading,
  carry: number,
): void {
  const loads = propellerLoads(reading, carry);
  discs.forEach(({ group, load }, index) => {
    setChanged(load, 'r', loadRadius(loads[index]));
    const stopped = reading.stopped[index];
    if (group.hasAttribute(STOPPED_ATTRIBUTE) !== stopped) {
      group.toggleAttribute(STOPPED_ATTRIBUTE, stopped);
    }
  });
  setChanged(wingLift, 'fill-opacity', wingOpacity(reading.wingShare));
}

function readingSource(state: AirTaxiStoreState) {
  return [state.phase, state.propellers, state.earlyTilt] as const;
}

function readingOf([phase, propellers, earlyTilt]: ReturnType<typeof readingSource>) {
  return liveReading({ phase, propellers, earlyTilt });
}

export function mapLabel(state: AirTaxiStoreState): string {
  const reading = liveReading(state);
  return t('gauge.propellerMapLabel', {
    working: formatNumber(workingCount(reading)),
    up: formatNumber(percentOf(propellersCarry(reading, state.phase))),
  });
}

export function mountPropellerMap(gauge: HTMLElement, store: AirTaxiStore): Disposer {
  const { graphic, discs, wingLift } = createGraphic();
  const turns = DISC_SPOTS.map(({ station }) => STATIONS[station].turn);
  const spin = createRingSpin(
    discs.map(({ ring }) => ring),
    turns,
  );
  const caption = html('p', { class: 'propeller-map__caption' });
  const figure = html('div', { class: 'propeller-map', 'data-propeller-map': '' }, [
    graphic,
    caption,
  ]);
  gauge.append(figure);
  return disposeAll([
    watchShallow(store, readingSource, (source) => {
      const reading = readingOf(source);
      showFlight(discs, wingLift, reading, propellersCarry(reading, source[0]));
      spin.setRates(reading.rpm);
    }),
    watch(
      store,
      (state) => state.playing,
      (playing) => spin.setRunning(playing),
    ),
    watchLocalized(
      store,
      () => t('gauge.propellerMap'),
      (text) => setText(caption, text),
    ),
    watchLocalized(store, mapLabel, (label) => setChanged(graphic, 'aria-label', label)),
    () => spin.dispose(),
    () => figure.remove(),
  ]);
}
