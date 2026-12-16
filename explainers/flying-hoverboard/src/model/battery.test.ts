import { describe, expect, it } from 'vitest';
import { batteryAt } from './battery';

describe('battery', () => {
  it('starts full and uses about a tenth over the flight', () => {
    const table = [
      { rider: 60, all: [90.7, 10.2], out: [90.1, 9.4] },
      { rider: 75, all: [88.8, 8.3], out: [88.1, 7.6] },
      { rider: 100, all: [85.5, 6.1], out: [84.5, 5.6] },
    ] as const;
    table.forEach(({ rider, all, out }) => {
      expect(batteryAt(0, rider, 'all').share).toBe(1);
      const end = batteryAt(68, rider, 'all');
      const endOut = batteryAt(68, rider, 'oneOut');
      expect(Math.abs(end.share * 100 - all[0])).toBeLessThan(0.1);
      expect(end.hoverMinutesLeft).toBeCloseTo(all[1], 1);
      expect(Math.abs(endOut.share * 100 - out[0])).toBeLessThan(0.1);
      expect(endOut.hoverMinutesLeft).toBeCloseTo(out[1], 1);
    });
  });

  it('only falls as the flight goes on', () => {
    let last = 1;
    for (let time = 0; time <= 68; time += 0.5) {
      const { share } = batteryAt(time, 75, 'oneOut');
      expect(share).toBeLessThanOrEqual(last);
      last = share;
    }
  });

  it('drops the hover time left when the motor stops', () => {
    expect(batteryAt(10.9, 75, 'oneOut').hoverMinutesLeft).toBeCloseTo(
      batteryAt(10.9, 75, 'all').hoverMinutesLeft,
      6,
    );
    expect(batteryAt(11.1, 75, 'oneOut').hoverMinutesLeft).toBeLessThan(
      batteryAt(11.1, 75, 'all').hoverMinutesLeft - 0.5,
    );
  });
});
