import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { t } from '@core/i18n';
import { MOMENTS, NEAR_WALL_S } from '../model';
import { createTunnelStore, liveReading } from '../state';
import type { TunnelStore } from '../state';
import { THEME } from '../theme';
import { mountTunnelGauge } from './mountGauge';
import { windowScale, windowX } from './supportWindow';
import { TEST_LOCALE, initTestLocale } from './testing';

const { gauge: gaugeText } = TEST_LOCALE;
const FIGURE = '[data-support-window]';
const TRANSLATE_X = /translate\(([-\d.]+) /;

function attribute(gauge: HTMLElement, selector: string, name: string): number {
  return Number(gauge.querySelector(selector)?.getAttribute(name));
}

function faceX(gauge: HTMLElement): number {
  const transform = gauge.querySelector('.support-window__face')?.getAttribute('transform') ?? '';
  return Number(TRANSLATE_X.exec(transform)?.[1]);
}

function figure(gauge: HTMLElement): HTMLElement | null {
  return gauge.querySelector<HTMLElement>(FIGURE);
}

describe('support window', () => {
  let unmount = () => {};
  beforeAll(() => initTestLocale());
  afterEach(() => {
    unmount();
    document.body.replaceChildren();
  });

  function mount(phase = 0): { store: TunnelStore; gauge: HTMLElement } {
    const store = createTunnelStore({ phase });
    const gauge = document.createElement('div');
    document.body.append(gauge);
    unmount = mountTunnelGauge(gauge, store);
    return { store, gauge };
  }

  it('draws the water below the window and the slurry inside it', () => {
    const { store, gauge } = mount();
    const pressure = liveReading(store.getState()).pressure;
    const scale = windowScale(pressure);
    const bandStart = attribute(gauge, '.support-window__band', 'x');
    const bandEnd = bandStart + attribute(gauge, '.support-window__band', 'width');
    expect(bandStart).toBe(windowX(pressure.minKpa, scale));
    expect(attribute(gauge, '.support-window__water', 'x1')).toBeLessThan(bandStart);
    expect(faceX(gauge)).toBeGreaterThan(bandStart);
    expect(faceX(gauge)).toBeLessThan(bandEnd);
    expect(gauge.querySelector('.support-window__face')?.getAttribute('fill')).toBe(THEME.text);
  });

  it('moves the slurry marker out of the window with the slider', () => {
    const { store, gauge } = mount();
    const bandStart = attribute(gauge, '.support-window__band', 'x');
    const bandEnd = bandStart + attribute(gauge, '.support-window__band', 'width');
    store.getState().setSupportShare(-0.4);
    expect(faceX(gauge)).toBeLessThan(bandStart);
    expect(gauge.querySelector('.support-window__face')?.getAttribute('fill')).toBe(THEME.alert);
    store.getState().setSupportShare(1.4);
    expect(faceX(gauge)).toBeGreaterThan(bandEnd);
  });

  it('names the slurry and the window in its caption and label', () => {
    const { gauge } = mount();
    expect(gauge.textContent).toContain(gaugeText.window);
    expect(gauge.querySelector('svg')?.getAttribute('aria-label')).toBe(
      t('gauge.windowLabel', { face: '10.1 bar', min: '9.3 bar', max: '12.2 bar' }),
    );
  });

  it('hides while the slurry is let down and once the face is open', () => {
    const { store, gauge } = mount();
    expect(figure(gauge)?.hidden).toBe(false);
    store.getState().setPhase(NEAR_WALL_S);
    expect(figure(gauge)?.hidden).toBe(true);
    store.getState().setPhase(MOMENTS.headThrough);
    expect(figure(gauge)?.hidden).toBe(true);
    store.getState().setPhase(0);
    expect(figure(gauge)?.hidden).toBe(false);
  });

  it('removes itself on unmount', () => {
    const { gauge } = mount();
    unmount();
    expect(figure(gauge)).toBeNull();
  });
});
