import { formatNumber } from '@core/format';
import { t } from '@core/i18n';
import { html, setText, svg } from '@core/ui/dom';
import { disposeAll } from '@core/ui/disposers';
import type { Disposer } from '@core/ui/disposers';
import { watchLocalized, watchShallow } from '@core/ui/subscribe';
import { SIDE_IDS } from '../ids';
import type { BalanceReading, RobotReading, Side } from '../ids';
import { liveReading } from '../state';
import type { HumanoidRobotStore, HumanoidRobotStoreState } from '../state';
import { THEME } from '../theme';
import { percentOf } from './format';
import { SOLE_PATH, TOE_PATH, footPlan, markPoint, planViewBox } from './footPlan';
import type { FootSpot } from './footPlan';

interface FootMarks {
  readonly feet: Readonly<Record<Side, SVGGElement>>;
  readonly lead: SVGLineElement;
  readonly mass: SVGGElement;
  readonly pressure: SVGCircleElement;
}

const PERCENT = 100;
const SHARE_OPACITY = 0.85;
const OPACITY_PRECISION = 100;
const PRESSURE_RADIUS = 4;
const MASS_RADIUS = 5.5;
const MASS_CROSS = 'M-8 0H8M0 -8V8';
const LIFTED_ATTRIBUTE = 'data-lifted';

const PALETTE: Readonly<Record<string, string>> = {
  '--foot-weight': THEME.weight,
  '--foot-pressure': THEME.centreOfPressure,
  '--foot-mass': THEME.centreOfMass,
};

function setChanged(element: Element, name: string, value: string | number): void {
  const text = String(value);
  if (element.getAttribute(name) !== text) element.setAttribute(name, text);
}

function createFoot(side: Side): SVGGElement {
  return svg('g', { class: 'foot-map__foot', 'data-side': side, 'fill-opacity': 0 }, [
    svg('path', { class: 'foot-map__sole', d: SOLE_PATH }),
    svg('path', { class: 'foot-map__toe', d: TOE_PATH }),
  ]);
}

function createMass(): SVGGElement {
  return svg('g', { class: 'foot-map__mass' }, [
    svg('path', { class: 'foot-map__mass-cross', d: MASS_CROSS }),
    svg('circle', { class: 'foot-map__mass-ring', r: MASS_RADIUS }),
  ]);
}

function createGraphic(): { graphic: SVGSVGElement; marks: FootMarks } {
  const feet = { left: createFoot('left'), right: createFoot('right') };
  const marks: FootMarks = {
    feet,
    lead: svg('line', { class: 'foot-map__lead' }),
    mass: createMass(),
    pressure: svg('circle', { class: 'foot-map__pressure', r: PRESSURE_RADIUS }),
  };
  const graphic = svg('svg', { class: 'foot-map__plan', viewBox: planViewBox(), role: 'img' }, [
    feet.left,
    feet.right,
    marks.lead,
    marks.mass,
    marks.pressure,
  ]);
  Object.entries(PALETTE).forEach(([name, color]) => graphic.style.setProperty(name, color));
  return { graphic, marks };
}

export function sideShares({ leftShare }: BalanceReading): Readonly<Record<Side, number>> {
  const left = percentOf(leftShare);
  return { left, right: PERCENT - left };
}

function isDown(balance: BalanceReading, side: Side): boolean {
  return side === 'left' ? balance.leftDown : balance.rightDown;
}

function shareOpacity(percent: number): string {
  const opacity = (percent / PERCENT) * SHARE_OPACITY;
  return String(Math.round(opacity * OPACITY_PRECISION) / OPACITY_PRECISION);
}

function showFoot(group: SVGGElement, spot: FootSpot, down: boolean, percent: number): void {
  setChanged(group, 'transform', `translate(${spot.cx} ${spot.cy}) rotate(${spot.angle})`);
  setChanged(group, 'fill-opacity', shareOpacity(down ? percent : 0));
  if (group.hasAttribute(LIFTED_ATTRIBUTE) === down) group.toggleAttribute(LIFTED_ATTRIBUTE, !down);
}

function showReading(marks: FootMarks, { skeleton, balance }: RobotReading): void {
  const { centre, feet } = footPlan(skeleton);
  const shares = sideShares(balance);
  feet.forEach((spot) =>
    showFoot(marks.feet[spot.side], spot, isDown(balance, spot.side), shares[spot.side]),
  );
  const [pressureX, pressureY] = markPoint(balance.cop, centre);
  const [massX, massY] = markPoint(balance.com, centre);
  setChanged(marks.pressure, 'cx', pressureX);
  setChanged(marks.pressure, 'cy', pressureY);
  setChanged(marks.mass, 'transform', `translate(${massX} ${massY})`);
  setChanged(marks.lead, 'x1', pressureX);
  setChanged(marks.lead, 'y1', pressureY);
  setChanged(marks.lead, 'x2', massX);
  setChanged(marks.lead, 'y2', massY);
}

function readingSource(state: HumanoidRobotStoreState) {
  return [state.phase, state.fit, state.gait, state.grip, state.kneeBend] as const;
}

function readingOf([phase, fit, gait, grip, kneeBend]: ReturnType<typeof readingSource>) {
  return liveReading({ phase, fit, gait, grip, kneeBend });
}

export function shareText(state: HumanoidRobotStoreState, side: Side): string {
  const value = sideShares(liveReading(state).balance)[side];
  return t('units.percent', { value: formatNumber(value) });
}

export function mapLabel(state: HumanoidRobotStoreState): string {
  const { left, right } = sideShares(liveReading(state).balance);
  return t('gauge.footMapLabel', { left: formatNumber(left), right: formatNumber(right) });
}

function createShares(): Readonly<Record<Side, HTMLElement>> {
  return {
    left: html('span', { class: 'foot-map__share', 'data-side': 'left' }),
    right: html('span', { class: 'foot-map__share', 'data-side': 'right' }),
  };
}

export function mountFootMap(gauge: HTMLElement, store: HumanoidRobotStore): Disposer {
  const { graphic, marks } = createGraphic();
  const shares = createShares();
  const caption = html('p', { class: 'foot-map__caption' });
  const figure = html('div', { class: 'foot-map', 'data-foot-map': '' }, [
    graphic,
    html('p', { class: 'foot-map__shares', 'aria-hidden': 'true' }, [shares.left, shares.right]),
    caption,
  ]);
  gauge.append(figure);
  return disposeAll([
    watchShallow(store, readingSource, (source) => showReading(marks, readingOf(source))),
    ...SIDE_IDS.map((side) =>
      watchLocalized(
        store,
        (state) => shareText(state, side),
        (text) => setText(shares[side], text),
      ),
    ),
    watchLocalized(
      store,
      () => t('gauge.footMap'),
      (text) => setText(caption, text),
    ),
    watchLocalized(store, mapLabel, (label) => setChanged(graphic, 'aria-label', label)),
    () => figure.remove(),
  ]);
}
