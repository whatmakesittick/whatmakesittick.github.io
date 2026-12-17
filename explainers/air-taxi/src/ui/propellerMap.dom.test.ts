import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '@core/i18n';
import { MOMENTS } from '../model';
import { createAirTaxiStore, liveReading } from '../state';
import type { AirTaxiStore } from '../state';
import { mountPropellerMap } from './propellerMap';
import { DISC_RADIUS, loadRadius } from './propellerPlan';
import { spinDegreesPerSecond } from './ringSpin';
import { TEST_LOCALE, initTestLocale } from './testing';

const HOVER_S = 12;
const ON_WING_S = 68;
const FRAME_MS = 50;
const MS_PER_SECOND = 1000;
const ROTATION = /rotate\((-?[\d.]+)\)/;

let frames: Map<number, FrameRequestCallback>;
let nextFrame: number;

function runFrame(now: number): void {
  const callbacks = [...frames.values()];
  frames.clear();
  callbacks.forEach((callback) => callback(now));
}

function loads(): number[] {
  return [...document.querySelectorAll('.propeller-map__load')].map((disc) =>
    Number(disc.getAttribute('r')),
  );
}

function stoppedStations(): string[] {
  return [...document.querySelectorAll('[data-station][data-stopped]')].map(
    (disc) => disc.getAttribute('data-station') ?? '',
  );
}

function ringAngles(): number[] {
  return [...document.querySelectorAll('.propeller-map__ring')].map((ring) =>
    Number(ROTATION.exec(ring.getAttribute('transform') ?? '')?.[1] ?? 0),
  );
}

function plan(): SVGSVGElement {
  const element = document.querySelector<SVGSVGElement>('.propeller-map__plan');
  if (!element) throw new Error('No propeller map');
  return element;
}

function wingTint(): number {
  return Number(document.querySelector('.propeller-map__wing-lift')?.getAttribute('fill-opacity'));
}

describe('propeller map', () => {
  let store: AirTaxiStore;
  let gauge: HTMLElement;
  let unmount = () => {};

  beforeAll(() => initTestLocale());

  beforeEach(() => {
    frames = new Map();
    nextFrame = 1;
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.set(nextFrame, callback);
      return nextFrame++;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  });

  afterEach(() => {
    unmount();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  function mount(phase: number, playing = false) {
    store = createAirTaxiStore({ phase, playing });
    gauge = document.createElement('div');
    document.body.append(gauge);
    unmount = mountPropellerMap(gauge, store);
  }

  it('draws six discs over the airframe with a caption and a label', () => {
    mount(HOVER_S);
    expect(document.querySelectorAll('[data-station]')).toHaveLength(6);
    expect(document.querySelector('.propeller-map__fuselage')).not.toBeNull();
    expect(gauge.textContent).toBe(TEST_LOCALE.gauge.propellerMap);
    expect(plan().getAttribute('aria-label')).toBe(
      t('gauge.propellerMapLabel', { working: '6', up: '100' }),
    );
  });

  it('fills the discs with their load and hands it to the wing', () => {
    mount(HOVER_S);
    loads().forEach((radius) => expect(radius).toBeCloseTo(loadRadius(1 / 6), 1));
    expect(wingTint()).toBe(0);
    store.getState().setPhase(MOMENTS.halfOnWing);
    loads().forEach((radius) => expect(radius).toBeLessThan(loadRadius(1 / 6)));
    expect(wingTint()).toBeGreaterThan(0);
    store.getState().setPhase(ON_WING_S);
    expect(loads()).toEqual([0, 0, 0, 0, 0, 0]);
    expect(plan().getAttribute('aria-label')).toBe(
      t('gauge.propellerMapLabel', { working: '6', up: '0' }),
    );
  });

  it('leaves the weight on the deck while the propellers spin up', () => {
    mount(0);
    expect(loads()).toEqual([0, 0, 0, 0, 0, 0]);
    expect(plan().getAttribute('aria-label')).toBe(
      t('gauge.propellerMapLabel', { working: '6', up: '0' }),
    );
    store.getState().setPhase(MOMENTS.liftOff);
    loads().forEach((radius) => expect(radius).toBeCloseTo(loadRadius(1 / 6), 1));
  });

  it('leaves the stopped pair hollow and loads the other four more', () => {
    mount(HOVER_S);
    store.getState().setPropellers('twoStopped');
    expect(stoppedStations()).toEqual(['2', '6']);
    const [left, , right, tip, tail] = loads();
    [left, right, tip, tail].forEach((radius) =>
      expect(radius).toBeGreaterThan(0.95 * DISC_RADIUS),
    );
    expect(plan().getAttribute('aria-label')).toBe(
      t('gauge.propellerMapLabel', { working: '4', up: '100' }),
    );
    store.getState().setPropellers('allSix');
    expect(stoppedStations()).toEqual([]);
  });

  it('spins each ring by its rpm and turn only while playing', () => {
    mount(HOVER_S);
    expect(frames.size).toBe(0);
    store.getState().play();
    runFrame(0);
    runFrame(FRAME_MS);
    const [rpm] = liveReading(store.getState()).rpm;
    const angles = ringAngles();
    const [tipLeft, inboardLeft] = angles;
    expect(tipLeft).toBeCloseTo((spinDegreesPerSecond(rpm) * FRAME_MS) / MS_PER_SECOND, 1);
    expect(inboardLeft).toBeLessThan(0);
    store.getState().pause();
    expect(frames.size).toBe(0);
    runFrame(2 * FRAME_MS);
    expect(ringAngles()).toEqual(angles);
  });

  it('keeps the rings still when the reader prefers reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    mount(HOVER_S, true);
    expect(frames.size).toBe(0);
  });

  it('removes itself and stops spinning on unmount', () => {
    mount(HOVER_S, true);
    expect(frames.size).toBe(1);
    unmount();
    unmount = () => {};
    expect(frames.size).toBe(0);
    expect(gauge.querySelector('[data-propeller-map]')).toBeNull();
  });
});
