import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import type { Side } from '../ids';
import { MOMENTS } from '../model';
import { createHumanoidRobotStore, liveReading } from '../state';
import type { HumanoidRobotStore } from '../state';
import { THEME } from '../theme';
import { sideShares } from './footMap';
import { markPoint, planCentre } from './footPlan';
import { mountRobotGauge } from './mountGauge';
import { KNEE_LABELS } from './readouts';
import { TEST_LOCALE, initTestLocale } from './testing';

const SINGLE_SUPPORT_S = 0.35;
const OTHER_SINGLE_SUPPORT_S = 1.05;
const STANDING_S = 20;
const PERCENT = 100;
const TRANSLATE = /translate\((-?[\d.]+) (-?[\d.]+)\)/;

function foot(side: Side): SVGGElement {
  const element = document.querySelector<SVGGElement>(`.foot-map__foot[data-side="${side}"]`);
  if (!element) throw new Error(`No ${side} foot`);
  return element;
}

function plan(): SVGSVGElement {
  const element = document.querySelector<SVGSVGElement>('.foot-map__plan');
  if (!element) throw new Error('No foot map');
  return element;
}

function footSpot(side: Side): readonly [number, number] {
  const [, x, y] = TRANSLATE.exec(foot(side).getAttribute('transform') ?? '') ?? [];
  return [Number(x), Number(y)];
}

function shareText(side: Side): string | null | undefined {
  return document.querySelector(`.foot-map__share[data-side="${side}"]`)?.textContent;
}

describe('foot map', () => {
  let store: HumanoidRobotStore;
  let gauge: HTMLElement;
  let unmount = () => {};

  beforeAll(() => initTestLocale());

  afterEach(() => {
    unmount();
    document.body.replaceChildren();
  });

  function mount(phase: number) {
    store = createHumanoidRobotStore({ phase, playing: false });
    gauge = document.createElement('div');
    document.body.append(gauge);
    unmount = mountRobotGauge(gauge, store);
  }

  it('draws both soles with the pressure point, the centre of mass, a caption and a label', () => {
    mount(STANDING_S);
    expect(document.querySelectorAll('.foot-map__foot')).toHaveLength(2);
    expect(document.querySelector('.foot-map__pressure')).not.toBeNull();
    expect(document.querySelector('.foot-map__mass')).not.toBeNull();
    expect(document.querySelector('.foot-map__caption')?.textContent).toBe(
      TEST_LOCALE.gauge.footMap,
    );
    const { left, right } = sideShares(liveReading(store.getState()).balance);
    expect(plan().getAttribute('aria-label')).toBe(
      t('gauge.footMapLabel', { left: String(left), right: String(right) }),
    );
    expect(plan().style.getPropertyValue('--foot-pressure')).toBe(THEME.centreOfPressure);
    expect(plan().style.getPropertyValue('--foot-mass')).toBe(THEME.centreOfMass);
    expect(plan().style.getPropertyValue('--foot-weight')).toBe(THEME.weight);
  });

  it('stands the right foot on the right and splits the weight between the two', () => {
    mount(STANDING_S);
    const [leftX] = footSpot('left');
    const [rightX] = footSpot('right');
    expect(leftX).toBeLessThan(0);
    expect(rightX).toBeGreaterThan(0);
    const { left, right } = sideShares(liveReading(store.getState()).balance);
    expect(left + right).toBe(PERCENT);
    expect(shareText('left')).toBe(t('units.percent', { value: String(left) }));
    expect(shareText('right')).toBe(t('units.percent', { value: String(right) }));
    expect(foot('left').hasAttribute('data-lifted')).toBe(false);
    expect(Number(foot('left').getAttribute('fill-opacity'))).toBeGreaterThan(0);
  });

  it('lifts the swing foot and puts all the weight on the other', () => {
    mount(SINGLE_SUPPORT_S);
    const { balance } = liveReading(store.getState());
    const lifted: Side = balance.leftDown ? 'right' : 'left';
    const standing: Side = lifted === 'left' ? 'right' : 'left';
    expect(foot(lifted).hasAttribute('data-lifted')).toBe(true);
    expect(foot(lifted).getAttribute('fill-opacity')).toBe('0');
    expect(foot(standing).hasAttribute('data-lifted')).toBe(false);
    expect(shareText(standing)).toBe(t('units.percent', { value: String(PERCENT) }));
    store.getState().setPhase(OTHER_SINGLE_SUPPORT_S);
    expect(foot(lifted).hasAttribute('data-lifted')).toBe(false);
    expect(foot(standing).hasAttribute('data-lifted')).toBe(true);
  });

  it('moves the pressure point and the centre of mass with the scrubber', () => {
    mount(MOMENTS.firstStep);
    const pressure = document.querySelector('.foot-map__pressure');
    const reading = liveReading(store.getState());
    const [x, y] = markPoint(reading.balance.cop, planCentre(reading.skeleton));
    expect(Number(pressure?.getAttribute('cx'))).toBe(x);
    expect(Number(pressure?.getAttribute('cy'))).toBe(y);
    const before = [pressure?.getAttribute('cy'), foot('right').getAttribute('transform')];
    store.getState().setPhase(SINGLE_SUPPORT_S);
    expect([pressure?.getAttribute('cy'), foot('right').getAttribute('transform')]).not.toEqual(
      before,
    );
    expect(document.querySelector('.foot-map__lead')?.getAttribute('x1')).toBe(
      pressure?.getAttribute('cx'),
    );
  });

  it("names the new robot's knee in the knee rows while it wakes", () => {
    mount(MOMENTS.crouched);
    const rows = Object.keys(KNEE_LABELS).map((id) => {
      const row = document.createElement('div');
      row.dataset.readout = id;
      row.append(document.createElement('dt'));
      gauge.append(row);
      return row.firstElementChild;
    });
    store.getState().setPhase(MOMENTS.kneeFlex);
    expect(rows.map((label) => label?.textContent)).toEqual([
      TEST_LOCALE.readouts.newKnee,
      TEST_LOCALE.readouts.newKneeTurns,
    ]);
    store.getState().setPhase(MOMENTS.crouched);
    expect(rows.map((label) => label?.getAttribute('data-i18n'))).toEqual([
      'readouts.knee',
      'readouts.kneePush',
    ]);
  });

  it('removes itself on unmount', () => {
    mount(STANDING_S);
    unmount();
    unmount = () => {};
    expect(gauge.querySelector('[data-foot-map]')).toBeNull();
  });
});
