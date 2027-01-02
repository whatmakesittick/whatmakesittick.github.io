import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PerspectiveCamera } from 'three';
import type { Mesh, Object3D, Scene, Vector2, WebGLRenderer } from 'three';
import type { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { initI18n, setLanguage } from '@core/i18n';
import { RING_RANGE, ringAt } from '../../../model';
import { plainContext, stateOf } from '../things.testkit';
import { AirRing, arrowLengthM } from './ring';

const saying = (aboutKmh: string) => () =>
  Promise.resolve({ units: { aboutKmh, metres: '{{value}} m' } });
const DESKTOP_PX = 900;
const PHONE_PX = 390;
const isText = (object: Object3D): object is CSS2DObject => 'isCSS2DObject' in object;

describe('the ring of air', () => {
  let ring: AirRing;
  const at = (ringM: number) => ring.take(stateOf({ preset: 'spin', ringM }));
  const texts = () => ring.root.children.filter(isText);
  const seenAt = (ringM: number, widthPx: number) => {
    at(ringM);
    ring.update(0, 0, 10);
    const camera = new PerspectiveCamera();
    camera.position.set(0, 3000, 9000);
    camera.updateMatrixWorld();
    const renderer = {
      getRenderTarget: () => ({ width: 1, height: 1 }),
      getSize: (size: Vector2) => size.set(widthPx, widthPx),
    };
    const [first] = ring.root.children as Mesh[];
    first.onBeforeRender(
      renderer as unknown as WebGLRenderer,
      null as unknown as Scene,
      camera,
      first.geometry,
      null as never,
      null as never,
    );
    return texts();
  };
  const awayM = ({ position }: CSS2DObject) => Math.hypot(position.x, position.z);
  const said = () => texts().map(({ element }) => element.textContent);

  beforeAll(() =>
    initI18n({
      en: saying('about {{value}} km/h'),
      de: saying('etwa {{value}} km/h'),
    }),
  );
  afterEach(() => ring.dispose());

  it('is shown in its own chapter only', () => {
    ring = new AirRing(plainContext());
    ring.take(stateOf({ preset: 'funnel' }));
    expect(ring.root.visible).toBe(false);
    at(RING_RANGE.max);
    expect(ring.root.visible).toBe(true);
  });

  it('says how fast it is, in the language of the page', async () => {
    ring = new AirRing(plainContext());
    at(RING_RANGE.max);
    expect(said()).toEqual(['1,000 m', 'about 50 km/h']);
    at(RING_RANGE.min);
    expect(said()).toEqual(['1,000 m', 'about 220 km/h']);
    await setLanguage('de');
    expect(said()).toEqual(['1.000 m', 'etwa 220 km/h']);
    await setLanguage('en');
  });

  it('keeps the start where it is and writes the speed at the near side of the ring', () => {
    ring = new AirRing(plainContext());
    const distances = [RING_RANGE.max, RING_RANGE.min].map((ringM) =>
      seenAt(ringM, DESKTOP_PX).map(awayM),
    );
    const [[startWide, speedWide], [startSmall, speedSmall]] = distances;
    expect(startWide).toBeCloseTo(startSmall, 3);
    expect(speedWide).toBeGreaterThan(speedSmall + 500);
    expect(texts()[1].position.z).toBeGreaterThan(0);
  });

  it('writes the speed beside the ring on a phone, where the controls lie below it', () => {
    ring = new AirRing(plainContext());
    const [start, speed] = seenAt(RING_RANGE.min, PHONE_PX);
    expect(speed.center.x).toBe(0);
    expect(speed.position.x).toBeGreaterThan(0);
    expect(speed.position.z).toBeGreaterThan(start.position.z);
    expect(awayM(speed)).toBeGreaterThan(RING_RANGE.min + 500);
  });

  it('has longer arrows the faster it turns, never longer than half the way round', () => {
    ring = new AirRing(plainContext());
    const [slow, fast] = [RING_RANGE.max, RING_RANGE.min].map((radiusM) =>
      arrowLengthM(ringAt(radiusM).speedMs),
    );
    expect(fast).toBeGreaterThan(1.8 * slow);
    expect(fast).toBeLessThan(Math.PI * RING_RANGE.min);
  });
});
