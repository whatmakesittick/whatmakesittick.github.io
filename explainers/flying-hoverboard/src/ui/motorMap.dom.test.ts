import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { isFilled } from '@core/ui/page.testkit';
import { MOTORS, SPIN_SIGNS } from '../model';
import { createHoverboardStore } from '../state';
import type { HoverboardStore } from '../state';
import { mountMotorMap, planPoint, planViewBox, spinArrowPath } from './motorMap';
import { TEST_LOCALE, initTestLocale } from './testing';

const HOVER_S = 13;
const GROUND_S = 2;
const ARC_FLAGS = /A[\d.]+ [\d.]+ 0 (\d) (\d)/;

function plan(): SVGSVGElement {
  const element = document.querySelector<SVGSVGElement>('.motor-map__plan');
  if (!element) throw new Error('No plan');
  return element;
}

function loads(): (string | null)[] {
  return [...document.querySelectorAll('.motor-map__disc')].map((disc) =>
    disc.getAttribute('fill-opacity'),
  );
}

function busiest(): string | undefined {
  return document.querySelector('.motor-map__busiest')?.textContent ?? undefined;
}

function stopped(): string[] {
  return [...document.querySelectorAll('[data-motor][data-stopped]')].map(
    (group) => group.getAttribute('data-motor') ?? '',
  );
}

describe('motor map geometry', () => {
  it('puts the nose up the page and the toe side to the right', () => {
    expect(planPoint([1.1, 0.46])).toEqual([46, -110]);
    expect(planPoint([-0.36, -0.78])).toEqual([-78, 36]);
    const [left, top, width, height] = planViewBox().split(' ').map(Number);
    expect(height).toBeGreaterThan(width);
    expect(left).toBe(-width / 2);
    expect(top).toBe(-height / 2);
  });

  it('turns the spin arrows clockwise or anticlockwise as seen from above', () => {
    expect(spinArrowPath(1).match(ARC_FLAGS)?.slice(1)).toEqual(['1', '1']);
    expect(spinArrowPath(-1).match(ARC_FLAGS)?.slice(1)).toEqual(['1', '0']);
    expect(SPIN_SIGNS.filter((sign) => sign > 0)).toHaveLength(MOTORS.length / 2);
  });
});

describe('motor map', () => {
  let store: HoverboardStore;
  let dispose: () => void;

  beforeAll(() => initTestLocale());

  beforeEach(() => {
    document.body.innerHTML = '<div class="gauge"></div>';
    store = createHoverboardStore({ playing: false, phase: HOVER_S });
    const gauge = document.querySelector<HTMLElement>('.gauge');
    if (!gauge) throw new Error('No gauge');
    dispose = mountMotorMap(gauge, store);
  });

  afterEach(() => dispose());

  it('draws ten motors with a caption, a busiest line and a label', () => {
    expect(document.querySelectorAll('[data-motor]')).toHaveLength(10);
    expect(document.querySelectorAll('.motor-map__spin')).toHaveLength(10);
    expect(document.querySelector('.motor-map__caption')?.textContent).toBe(
      TEST_LOCALE.gauge.motorMap,
    );
    expect(busiest()).toBe('Busiest motor 46 %');
    expect(isFilled(plan().getAttribute('aria-label'))).toBe(true);
    expect(stopped()).toEqual([]);
  });

  it('fills each disc by its share of 30 kgf and follows the scrubber', () => {
    const hover = loads();
    hover.forEach((opacity) => expect(Number(opacity)).toBeCloseTo(0.43, 1));
    store.getState().setPhase(GROUND_S);
    expect(loads()).not.toEqual(hover);
    expect(busiest()).not.toBe('Busiest motor 46 %');
  });

  it('follows the rider and the motors at the same phase', () => {
    const before = loads();
    const label = plan().getAttribute('aria-label');
    store.getState().setRiderKg(100);
    expect(store.getState().phase).toBe(HOVER_S);
    expect(loads()).not.toEqual(before);
    const heavier = loads();
    store.getState().setMotors('oneOut');
    expect(loads()).not.toEqual(heavier);
    expect(stopped()).toEqual(['cornerNoseToe']);
    expect(loads()[0]).toBe('0');
    expect(plan().getAttribute('aria-label')).not.toBe(label);
    store.getState().setMotors('all');
    expect(stopped()).toEqual([]);
  });

  it('removes itself on dispose', () => {
    dispose();
    expect(document.querySelector('[data-motor-map]')).toBeNull();
  });
});
