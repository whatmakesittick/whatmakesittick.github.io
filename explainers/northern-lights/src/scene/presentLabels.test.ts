import { describe, expect, it, vi } from 'vitest';
import type { Inputs, PartId } from '../ids';
import { CITY_IDS, CITY_PINS, WORLD_PARTS } from '../ids';
import { CITIES, OPENING, assemblyStateOf } from '../model';
import { DESKTOP, PHONE_PAGE } from '@core/scene/stages.testkit';
import { cameraFor } from './framing.testkit';
import { HOLD_UNITS, PresentLabels, counted, labelsOf, mostLabels } from './presentLabels';
import type { ShownPicture } from './presentLabels';
import { siteOn } from './stage';

type Change = Partial<Inputs>;

function picture(change: Change, unit: number, small = false, closed = 0): ShownPicture {
  const state = assemblyStateOf({ ...OPENING, ...change }, unit, false);
  const { x, y, z } = cameraFor(state, small ? PHONE_PAGE : DESKTOP).position;
  return { state, small, closed, eye: [x, y, z] };
}

const names = (change: Change, unit = 54): readonly PartId[] => labelsOf(picture(change, unit));
const onPhone = (change: Change, unit = 54): readonly PartId[] =>
  labelsOf(picture(change, unit, true));

const LINES = { ...OPENING.view, lines: true };
const CURTAIN: Change = { sight: 'orbit', preset: 'colours' };
const RING: Change = { sight: 'orbit', preset: 'ring' };
const WHOLE: Change = { sight: 'field', preset: 'wind' };
const TAIL: Change = { sight: 'field', preset: 'tail' };

const PICTURES: readonly Change[] = [
  {},
  { imf: 'north' },
  { view: LINES },
  { view: LINES, standKm: 0 },
  { standKm: 700 },
  { preset: 'watch', capture: 'eye' },
  CURTAIN,
  { ...CURTAIN, energyStep: 0 },
  { ...CURTAIN, energyStep: 19 },
  { ...CURTAIN, filter: 'red' },
  RING,
  ...CITY_IDS.map((city) => ({ ...RING, city, turned: true }) as const),
  { sight: 'orbit' },
  WHOLE,
  { ...WHOLE, imf: 'north' },
  TAIL,
  { ...TAIL, imf: 'north' },
];

const UNITS = Array.from({ length: 1001 }, (_, index) => index / 10);

describe('the names in a picture', () => {
  it('are at most six on a wide stage, three on a small one, and all of one world', () => {
    PICTURES.forEach((change) =>
      UNITS.filter((unit) => unit % 2 === 0).forEach((unit) =>
        [false, true].forEach((small) => {
          const shown = picture(change, unit, small);
          const parts = labelsOf(shown);
          expect(counted(parts).length).toBeLessThanOrEqual(mostLabels(small));
          expect(new Set(parts).size).toBe(parts.length);
          expect(WORLD_PARTS[shown.state.sight]).toEqual(expect.arrayContaining([...parts]));
        }),
      ),
    );
  });

  it('follow the light through the night', () => {
    expect(names({}, 30)).toEqual(['arc', 'vega', 'polaris']);
    expect(names({}, 56)).not.toContain('arc');
    expect(names({ standKm: 0 }, 56)).toContain('corona');
    expect(names({ standKm: 700 }, 56)).not.toContain('corona');
    expect(names({}, 92)).not.toContain('rays');
    expect(names({ imf: 'north' }, 60)).toContain('arc');
  });

  it('put the line first when the reader asks for it', () => {
    expect(names({ view: LINES })[0]).toBe('fieldLine');
    expect(onPhone({ view: LINES })[0]).toBe('fieldLine');
  });

  it('name the colours that can be seen', () => {
    expect(names({ ...CURTAIN, energyStep: 0 })).toEqual(expect.arrayContaining(['green', 'red']));
    expect(names({ ...CURTAIN, energyStep: 19 })).toContain('pinkHem');
    expect(names({ ...CURTAIN, energyStep: 19 })).not.toContain('red');
    expect(names(CURTAIN)).not.toContain('violet');
    expect(names({ ...CURTAIN, filter: 'violet' })).toContain('violet');
    expect(names({ ...CURTAIN, filter: 'violet' })).not.toContain('green');
  });

  it('name the city of the reader once the Earth has turned to it', () => {
    CITY_IDS.forEach((city) => {
      expect(names({ ...RING, city, turned: true }), city).toContain(CITY_PINS[city]);
      const shown = picture({ ...RING, city, turned: true }, 54);
      const { x, y, z } = siteOn(CITIES[city]);
      const behind: ShownPicture = { ...shown, eye: [-3 * x, -3 * y, -3 * z] };
      expect(labelsOf(behind)).not.toContain(CITY_PINS[city]);
    });
  });

  it('name the reconnection and what it throws out only while the tail breaks', () => {
    expect(names(TAIL, 20)).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
    expect(names(TAIL, 22)).toEqual(['reconnection', 'p1', 'p2', 'p3', 'p4', 'p5']);
    expect(names(TAIL, 26)).toEqual(expect.arrayContaining(['reconnection', 'jet', 'plasmoid']));
    expect(names({ ...TAIL, imf: 'north' }, 26)).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
    [22, 26].forEach((unit) => expect(onPhone(TAIL, unit)).toEqual(['reconnection', 'p1', 'p2']));
  });
});

describe('the names on the stage', () => {
  function presented() {
    const setWanted = vi.fn<(wanted: ReadonlySet<string>) => void>();
    const labels = new PresentLabels({ setWanted });
    const last = () => [...(setWanted.mock.lastCall?.[0] ?? [])];
    labels.setWanted(new Set(['arc']));
    return { labels, setWanted, last };
  }

  it('follow the picture, and wait behind the curtain', () => {
    const { labels, setWanted, last } = presented();
    labels.refresh(picture(WHOLE, 10));
    expect(last()).toContain('magnetopause');
    const calls = setWanted.mock.calls.length;
    labels.refresh(picture(WHOLE, 11));
    expect(setWanted).toHaveBeenCalledTimes(calls);
    labels.refresh(picture(WHOLE, 11, false, 0.4));
    expect(last()).toEqual([]);
  });

  it('go when the reader turns them off, and before there is a picture', () => {
    const { labels, last } = presented();
    labels.refresh(null);
    expect(last()).toEqual([]);
    labels.refresh(picture({}, 30));
    expect(last()).not.toEqual([]);
    labels.setWanted(new Set());
    expect(last()).toEqual([]);
  });

  it('never flicker while the scrubber moves in small steps, there and back', () => {
    PICTURES.forEach((change) =>
      [false, true].forEach((small) => {
        const { labels, setWanted } = presented();
        labels.refresh(picture(change, 0, small));
        const changes: number[] = [];
        [...UNITS, ...[...UNITS].reverse()].forEach((unit, index) => {
          const calls = setWanted.mock.calls.length;
          labels.refresh(picture(change, unit, small));
          if (setWanted.mock.calls.length > calls && index > 0) changes.push(index / 10);
        });
        changes
          .slice(1)
          .forEach((at, index) => expect(at - changes[index]).toBeGreaterThan(HOLD_UNITS - 0.01));
      }),
    );
  });

  it('add the city as soon as the turn has brought it to the eye', () => {
    const { labels, last } = presented();
    const shown = picture({ ...RING, city: 'newYork', turned: true }, 52);
    const [x, y, z] = shown.eye;
    labels.refresh(picture({ ...RING, city: 'tokyo', turned: true }, 52));
    labels.refresh({ ...shown, eye: [-x, -y, -z] });
    expect(last()).not.toContain('pinNewYork');
    labels.refresh(shown);
    expect(last()).toContain('pinNewYork');
  });

  it('change at once when the reader changes the picture', () => {
    const { labels, last } = presented();
    labels.refresh(picture({}, 56));
    labels.refresh(picture({ standKm: 0 }, 56));
    expect(last()).toContain('corona');
    labels.refresh(picture({ standKm: 700 }, 56));
    expect(last()).not.toContain('corona');
  });
});
