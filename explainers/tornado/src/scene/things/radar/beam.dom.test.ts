import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { InstancedBufferGeometry, Mesh } from 'three';
import type { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { initI18n } from '@core/i18n';
import { RADAR_RANGE, beamAt } from '../../../model';
import { RadarBeam } from './beam';

const FLAT = () => 0;
const units = { aboutMetres: 'about {{value}} m', aboutKilometres: 'about {{value}} km' };

describe('the beam of the radar', () => {
  let beam: RadarBeam;
  const heights = () => {
    const { geometry } = beam.root.children[0] as Mesh;
    const places = geometry.getAttribute('position');
    return Array.from({ length: places.count }, (_, at) => places.getY(at));
  };
  const lines = () => (beam.root.children[1] as Mesh).geometry as InstancedBufferGeometry;

  beforeAll(() => initI18n({ en: () => Promise.resolve({ units }) }));
  afterEach(() => beam.dispose());

  it('rises from the radar into the slab', () => {
    beam = new RadarBeam(FLAT);
    const reading = beamAt(100);
    beam.aim(reading);
    expect(Math.min(...heights())).toBe(0);
    expect(Math.max(...heights())).toBeCloseTo(reading.topM, 1);
  });

  it('writes its height at the pole', () => {
    beam = new RadarBeam(FLAT);
    const number = beam.root.children[2] as CSS2DObject;
    beam.aim(beamAt(65));
    expect(number.element.textContent).toBe('about 820 m');
    beam.aim(beamAt(200));
    expect(number.element.textContent).toBe('about 4.1 km');
  });

  it('has room for all its lines at the greatest distance', () => {
    beam = new RadarBeam(FLAT);
    beam.aim(beamAt(RADAR_RANGE.max));
    const { instanceCount, attributes } = lines();
    expect(instanceCount).toBeLessThanOrEqual(attributes.aFrom.count);
    expect(instanceCount).toBeGreaterThan(100);
  });
});
