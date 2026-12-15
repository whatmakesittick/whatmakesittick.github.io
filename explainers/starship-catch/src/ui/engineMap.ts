import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { FULL_TURN } from '@core/math';
import { html, setAttributes, setText, svg } from '@core/ui/dom';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { watch, watchLocalized } from '@core/ui/subscribe';
import { VEHICLE_IDS } from '../ids';
import type { VehicleId, VehicleReading } from '../ids';
import { BOOSTER, ENGINE_RINGS, SHIP } from '../model';
import { liveReading } from '../state';
import type { StarshipCatchStore } from '../state';
import { THEME } from '../theme';
import { ENGINE_TOTALS } from './format';

interface EngineSpot {
  x: number;
  y: number;
}

const VIEW_SIZE = 100;
const CENTRE = VIEW_SIZE / 2;
const HULL_RADIUS = 46;
const SCALE = HULL_RADIUS / BOOSTER.radius;
const BELL_SHARE = 0.85;
const BELL_RADIUS: Readonly<Record<VehicleId, number>> = {
  booster: BOOSTER.nozzleExitRadius * SCALE * BELL_SHARE,
  ship: SHIP.nozzleExitRadius * SCALE * BELL_SHARE,
};
const COORDINATE_PRECISION = 100;
const NOT_DRAWN = 'none';

const CAPTION_KEYS: Readonly<Record<VehicleId, string>> = {
  booster: 'gauge.engineMap',
  ship: 'gauge.shipEngineMap',
};

const LABEL_KEYS: Readonly<Record<VehicleId, string>> = {
  booster: 'gauge.engineMapLabel',
  ship: 'gauge.shipEngineMapLabel',
};

function round(value: number): number {
  return Math.round(value * COORDINATE_PRECISION) / COORDINATE_PRECISION;
}

function ring(count: number, radius: number): EngineSpot[] {
  return Array.from({ length: count }, (_, index) => {
    const azimuth = (index * FULL_TURN) / count;
    return {
      x: round(CENTRE + radius * SCALE * Math.cos(azimuth)),
      y: round(CENTRE - radius * SCALE * Math.sin(azimuth)),
    };
  });
}

export const ENGINE_SPOTS: Readonly<Record<VehicleId, readonly EngineSpot[]>> = {
  booster: ENGINE_RINGS.flatMap(({ count, radius }) => ring(count, radius)),
  ship: ring(ENGINE_TOTALS.ship, SHIP.seaLevelRadius),
};

function bells(vehicle: VehicleId): SVGCircleElement[] {
  return ENGINE_SPOTS[vehicle].map(({ x, y }) =>
    svg('circle', {
      class: 'engine-map__bell',
      cx: x,
      cy: y,
      r: round(BELL_RADIUS[vehicle]),
      fill: THEME.flame,
      'fill-opacity': 0,
    }),
  );
}

function createGraphic() {
  const groups = Object.fromEntries(
    VEHICLE_IDS.map((id) => [id, svg('g', { 'data-vehicle': id }, bells(id))]),
  ) as Record<VehicleId, SVGGElement>;
  const hull = svg('circle', {
    class: 'engine-map__hull',
    cx: CENTRE,
    cy: CENTRE,
    r: HULL_RADIUS,
  });
  const graphic = svg(
    'svg',
    { class: 'engine-map', viewBox: `0 0 ${VIEW_SIZE} ${VIEW_SIZE}`, role: 'img' },
    [hull, ...VEHICLE_IDS.map((id) => groups[id])],
  );
  return { graphic, groups };
}

function showThrottles(groups: Record<VehicleId, SVGGElement>, vehicle: VehicleReading): void {
  VEHICLE_IDS.forEach((id) =>
    setAttributes(groups[id], { display: id === vehicle.id ? undefined : NOT_DRAWN }),
  );
  Array.from(groups[vehicle.id].children).forEach((bell, index) =>
    setAttributes(bell, { 'fill-opacity': round(vehicle.throttles[index] ?? 0) }),
  );
}

function describeEngines(vehicle: VehicleReading): string {
  return t(LABEL_KEYS[vehicle.id], {
    count: formatNumber(vehicle.enginesLit),
    total: formatNumber(ENGINE_TOTALS[vehicle.id]),
  });
}

export function mountEngineMap(gauge: HTMLElement, store: StarshipCatchStore): Disposer {
  const { graphic, groups } = createGraphic();
  const caption = html('p', { class: 'engine-map__caption' });
  const figure = html('div', { class: 'engine-map__figure', 'data-engine-map': '' }, [
    graphic,
    caption,
  ]);
  gauge.append(figure);
  return disposeAll([
    watch(
      store,
      (state) => liveReading(state).vehicle,
      (vehicle) => showThrottles(groups, vehicle),
    ),
    watchLocalized(
      store,
      (state) => liveReading(state).vehicle.id,
      (vehicle) => {
        caption.setAttribute('data-i18n', CAPTION_KEYS[vehicle]);
        setText(caption, t(CAPTION_KEYS[vehicle]));
      },
    ),
    watchLocalized(
      store,
      (state) => describeEngines(liveReading(state).vehicle),
      (label) => setAttributes(graphic, { 'aria-label': label }),
    ),
    () => figure.remove(),
  ]);
}
