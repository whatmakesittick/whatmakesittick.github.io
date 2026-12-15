import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { translateDom } from '@core/i18n/dom';
import { clamp, toRadians } from '@core/math';
import { html, setAttributes, setText, svg } from '@core/ui/dom';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { watchLocalized, watchShallow } from '@core/ui/subscribe';
import type { FlightReading, PlanOffset } from '../ids';
import { BOARD, MOTORS, PROP_RADIUS_M, SPIN_SIGNS } from '../model';
import type { MotorSpec } from '../model';
import { liveReading } from '../state';
import type { HoverboardStore, HoverboardStoreState } from '../state';
import { THEME } from '../theme';
import { percentOf } from './format';
import { busiestShare } from './loads';

type Point2 = readonly [x: number, y: number];

const UNITS_PER_M = 100;
const MARGIN_M = 0.06;
const DECK_TAPER_M = 0.3;
const HUB_RADIUS_M = 0.04;
const CROSS_HALF_M = 0.15;
const ARROW = { radiusM: 0.14, spanDeg: 280, headM: 0.075, halfWidthM: 0.055 } as const;
const NOSE_MARK = { tipM: 1.25, depthM: 0.09, halfWidthM: 0.08 } as const;
const TOP_DEG = -90;
const HALF_TURN_DEG = 180;
const FULL_TURN_DEG = 360;
const COORDINATE_PRECISION = 100;
const OPACITY_PRECISION = 100;
const LANGUAGE_ONLY = () => null;

const HALF_LENGTH = BOARD.deck.length / 2;
const HALF_WIDTH = BOARD.deck.width / 2;
const HALF_END = BOARD.deck.endWidth / 2;
const SHOULDER = HALF_LENGTH - DECK_TAPER_M;

interface MotorMark {
  group: SVGGElement;
  disc: SVGCircleElement;
}

function round(value: number): number {
  return Math.round(value * COORDINATE_PRECISION) / COORDINATE_PRECISION;
}

export function planPoint([x, z]: PlanOffset): Point2 {
  return [round(z * UNITS_PER_M), round(-x * UNITS_PER_M)];
}

function pointText([x, y]: Point2): string {
  return `${x} ${y}`;
}

function linePath(points: readonly PlanOffset[]): string {
  return points
    .map((point, index) => `${index ? 'L' : 'M'}${pointText(planPoint(point))}`)
    .join(' ');
}

function extent(axis: (motor: MotorSpec) => number): number {
  const reach = Math.max(...MOTORS.map((motor) => Math.abs(axis(motor))));
  return (reach + PROP_RADIUS_M + MARGIN_M) * UNITS_PER_M;
}

export function planViewBox(): string {
  const halfWidth = extent((motor) => motor.z);
  const halfHeight = extent((motor) => motor.x);
  return [-halfWidth, -halfHeight, 2 * halfWidth, 2 * halfHeight].map(round).join(' ');
}

const DECK_OUTLINE: readonly PlanOffset[] = [
  [HALF_LENGTH, HALF_END],
  [SHOULDER, HALF_WIDTH],
  [-SHOULDER, HALF_WIDTH],
  [-HALF_LENGTH, HALF_END],
  [-HALF_LENGTH, -HALF_END],
  [-SHOULDER, -HALF_WIDTH],
  [SHOULDER, -HALF_WIDTH],
  [HALF_LENGTH, -HALF_END],
];

function armRoot({ x, z, group }: MotorSpec): PlanOffset | null {
  const [rootX, rootZ] = BOARD.arms.cornerRoot;
  if (group === 'cornerMotors') return [Math.sign(x) * rootX, Math.sign(z) * rootZ];
  if (group === 'sideMotors') return [x, Math.sign(z) * HALF_WIDTH];
  return null;
}

function armPath(): string {
  return MOTORS.flatMap((motor) => {
    const root = armRoot(motor);
    return root ? [linePath([root, [motor.x, motor.z]])] : [];
  }).join(' ');
}

function nosePath(): string {
  const { tipM, depthM, halfWidthM } = NOSE_MARK;
  return linePath([
    [tipM - depthM, -halfWidthM],
    [tipM, 0],
    [tipM - depthM, halfWidthM],
  ]);
}

function polar(radius: number, degrees: number): Point2 {
  const angle = toRadians(degrees);
  return [radius * Math.cos(angle), radius * Math.sin(angle)];
}

function scaled([x, y]: Point2): string {
  return pointText([round(x * UNITS_PER_M), round(y * UNITS_PER_M)]);
}

export function spinArrowPath(sign: number): string {
  const { radiusM, spanDeg, headM, halfWidthM } = ARROW;
  const start = TOP_DEG + (sign * (FULL_TURN_DEG - spanDeg)) / 2;
  const end = start + sign * spanDeg;
  const [endX, endY] = polar(radiusM, end);
  const [radialX, radialY] = polar(1, end);
  const [travelX, travelY] = [-sign * radialY, sign * radialX];
  const baseX = endX - headM * travelX;
  const baseY = endY - headM * travelY;
  const radius = round(radiusM * UNITS_PER_M);
  const largeArc = spanDeg > HALF_TURN_DEG ? 1 : 0;
  const sweep = sign > 0 ? 1 : 0;
  return [
    `M${scaled(polar(radiusM, start))}`,
    `A${radius} ${radius} 0 ${largeArc} ${sweep} ${scaled([endX, endY])}`,
    `M${scaled([baseX + halfWidthM * radialX, baseY + halfWidthM * radialY])}`,
    `L${scaled([endX, endY])}`,
    `L${scaled([baseX - halfWidthM * radialX, baseY - halfWidthM * radialY])}`,
  ].join(' ');
}

function crossPath(): string {
  const half = round(CROSS_HALF_M * UNITS_PER_M);
  return `M${-half} ${-half} L${half} ${half} M${half} ${-half} L${-half} ${half}`;
}

function createMotor(motor: MotorSpec, index: number): MotorMark {
  const [cx, cy] = planPoint([motor.x, motor.z]);
  const disc = svg('circle', {
    class: 'motor-map__disc',
    r: round(PROP_RADIUS_M * UNITS_PER_M),
    'fill-opacity': 0,
  });
  const group = svg(
    'g',
    { class: 'motor-map__motor', 'data-motor': motor.id, transform: `translate(${cx} ${cy})` },
    [
      disc,
      svg('path', { class: 'motor-map__spin', d: spinArrowPath(SPIN_SIGNS[index]) }),
      svg('circle', { class: 'motor-map__hub', r: round(HUB_RADIUS_M * UNITS_PER_M) }),
      svg('path', { class: 'motor-map__cross', d: crossPath() }),
    ],
  );
  return { group, disc };
}

function createPlan() {
  const motors = MOTORS.map(createMotor);
  const graphic = svg('svg', { class: 'motor-map__plan', viewBox: planViewBox(), role: 'img' }, [
    svg('path', { class: 'motor-map__arms', d: armPath() }),
    svg('path', { class: 'motor-map__deck', d: `${linePath(DECK_OUTLINE)} Z` }),
    svg('path', { class: 'motor-map__nose', d: nosePath() }),
    ...motors.map(({ group }) => group),
  ]);
  graphic.style.setProperty('--motor-load', THEME.thrust);
  graphic.style.setProperty('--motor-stopped', THEME.stopped);
  return { graphic, motors };
}

function loadOpacity(share: number): string {
  return String(Math.round(clamp(share, 0, 1) * OPACITY_PRECISION) / OPACITY_PRECISION);
}

function showLoads(motors: readonly MotorMark[], flight: FlightReading): void {
  motors.forEach(({ group, disc }, index) => {
    const opacity = loadOpacity(flight.motorShares[index]);
    if (disc.getAttribute('fill-opacity') !== opacity) disc.setAttribute('fill-opacity', opacity);
    setAttributes(group, { 'data-stopped': index === flight.stopped });
  });
}

function readingSource(state: HoverboardStoreState) {
  return [state.phase, state.riderKg, state.motors] as const;
}

function busiestText(state: HoverboardStoreState): string {
  const percent = percentOf(busiestShare(liveReading(state).flight));
  return t('gauge.busiest', { percent: formatNumber(percent) });
}

function mapLabel(state: HoverboardStoreState): string {
  const { flight } = liveReading(state);
  const key = flight.stopped === null ? 'gauge.motorMapLabel' : 'gauge.motorMapStopped';
  return t(key, { busiest: formatNumber(percentOf(busiestShare(flight))) });
}

export function mountMotorMap(gauge: HTMLElement, store: HoverboardStore): Disposer {
  const { graphic, motors } = createPlan();
  const busiest = html('p', { class: 'motor-map__busiest number' });
  const text = html('div', { class: 'motor-map__text' }, [
    html('p', { class: 'motor-map__caption', 'data-i18n': 'gauge.motorMap' }),
    busiest,
  ]);
  const figure = html('div', { class: 'motor-map', 'data-motor-map': '' }, [graphic, text]);
  gauge.append(figure);
  return disposeAll([
    watchShallow(store, readingSource, ([phase, riderKg, motorsChoice]) =>
      showLoads(motors, liveReading({ phase, riderKg, motors: motorsChoice }).flight),
    ),
    watchLocalized(store, LANGUAGE_ONLY, () => translateDom(figure)),
    watchLocalized(store, busiestText, (text) => setText(busiest, text)),
    watchLocalized(store, mapLabel, (label) => setAttributes(graphic, { 'aria-label': label })),
    () => figure.remove(),
  ]);
}
