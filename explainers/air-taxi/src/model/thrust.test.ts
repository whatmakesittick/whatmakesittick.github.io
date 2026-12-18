import { describe, expect, it } from 'vitest';
import { STATION_IDS } from '../ids';
import { STATIONS, hoverHubs } from './layout';
import { STOPPED_STATIONS, THRUST_SHARES, isStopped, rpmForShare, yawTrimFor } from './thrust';

const TOLERANCE = 1e-6;

describe('thrust shares', () => {
  const hubs = hoverHubs();

  it.each(['allSix', 'twoStopped'] as const)('balances %s about the centre of mass', (set) => {
    const shares = THRUST_SHARES[set];
    expect(shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1, 9);
    const pitch = STATION_IDS.reduce((sum, id, i) => sum + shares[i] * hubs[id][0], 0);
    const roll = STATION_IDS.reduce((sum, id, i) => sum + shares[i] * hubs[id][2], 0);
    expect(Math.abs(pitch)).toBeLessThan(TOLERANCE);
    expect(Math.abs(roll)).toBeLessThan(TOLERANCE);
  });

  it('shares six working propellers evenly', () => {
    THRUST_SHARES.allSix.forEach((share) => expect(share).toBeCloseTo(1 / 6, 3));
  });

  it('stops a diagonal pair that turns opposite ways and keeps the rest near a quarter', () => {
    const [first, second] = STOPPED_STATIONS.twoStopped;
    expect(STATIONS[first].turn).not.toBe(STATIONS[second].turn);
    expect(STATIONS[first].side).not.toBe(STATIONS[second].side);
    STATION_IDS.forEach((id, i) => {
      const share = THRUST_SHARES.twoStopped[i];
      if (isStopped('twoStopped', id)) expect(share).toBe(0);
      else expect(share).toBeGreaterThan(0.23);
      expect(share).toBeLessThan(0.27);
    });
  });

  it('leaves two working propellers turning each way', () => {
    const working = STATION_IDS.filter((id) => !isStopped('twoStopped', id));
    expect(working.filter((id) => STATIONS[id].turn === 1)).toHaveLength(2);
  });

  it('turns the mirror pairs opposite ways and alternates round the hover ring', () => {
    const ring = [2, 3, 4, 6, 5, 1] as const;
    ring.forEach((id, i) =>
      expect(STATIONS[id].turn).not.toBe(STATIONS[ring[(i + 1) % ring.length]].turn),
    );
    expect(STATIONS[3].turn).toBe(1);
  });

  it('speeds a loaded propeller up with the square root of its share', () => {
    expect(rpmForShare(700, 1 / 6)).toBeCloseTo(700, 6);
    expect(rpmForShare(700, 0.258)).toBeGreaterThan(860);
  });

  it('trims yaw only with two stopped while the propellers carry weight', () => {
    expect(yawTrimFor(1, 'allSix', 1)).toBe(0);
    expect(yawTrimFor(1, 'twoStopped', 0)).toBe(0);
    expect(yawTrimFor(1, 'twoStopped', 1)).toBe(-yawTrimFor(4, 'twoStopped', 1));
  });
});
