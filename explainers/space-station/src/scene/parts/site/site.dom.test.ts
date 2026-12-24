import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runNow } from '@core/scene/pacing';
import { assemblyStateAt, partContext } from '../../testing';
import type { DetailPart, Shot } from '../detail';
import { buildSite } from '.';

const FRAME_S = 0.05;
const OLD_PUMP_ON_ITS_WAY = 85;
const NEAR: Shot = { metresToTarget: 10, hidesRepair: false };

describe('the work site', () => {
  const context = partContext();
  const refreshShadows = vi.mocked(context.refreshShadows);
  let site: DetailPart;

  const isDrawn = (name: string) => site.root.getObjectByName(name)?.visible;
  const step = (shot: Shot): boolean => site.update(FRAME_S, shot);
  const settle = (shot: Shot): void => {
    for (let i = 0; i < 40; i += 1) step(shot);
    refreshShadows.mockClear();
  };

  beforeEach(() => {
    site = runNow(buildSite(context, assemblyStateAt('swap', OLD_PUMP_ON_ITS_WAY)));
    settle(NEAR);
  });

  it('asks for a frame and new shadows when the repair leaves the picture and comes back', () => {
    expect(step(NEAR)).toBe(false);
    expect(refreshShadows).not.toHaveBeenCalled();
    for (const hidesRepair of [true, false]) {
      expect(step({ ...NEAR, hidesRepair })).toBe(true);
      expect(refreshShadows).toHaveBeenCalledOnce();
      ['walker-striped', 'walker-plain', 'station-arm'].forEach((name) =>
        expect(isDrawn(name), name).toBe(!hidesRepair),
      );
      settle({ ...NEAR, hidesRepair });
      expect(step({ ...NEAR, hidesRepair })).toBe(false);
    }
  });

  it('asks for new shadows when one plain mesh takes over for the far views', () => {
    const far = { ...NEAR, metresToTarget: 100 };
    expect(step(far)).toBe(true);
    expect(isDrawn('site-far')).toBe(true);
    expect(refreshShadows).toHaveBeenCalledOnce();
    expect(step(far)).toBe(false);
  });

  it('asks for new shadows for as long as the cover of the module opens', () => {
    site.setState(assemblyStateAt('box', OLD_PUMP_ON_ITS_WAY));
    let frames = 0;
    while (step(NEAR)) frames += 1;
    expect(frames).toBeGreaterThan(10);
    expect(refreshShadows).toHaveBeenCalledTimes(frames);
  });
});
