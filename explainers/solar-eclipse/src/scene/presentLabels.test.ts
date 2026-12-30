import { describe, expect, it, vi } from 'vitest';
import type { Inputs, PartId } from '../ids';
import { MONTH_IDS } from '../ids';
import { OPENING, assemblyStateOf } from '../model';
import { PresentLabels, labelsOf } from './presentLabels';
import type { ShownPicture } from './presentLabels';

type Change = Partial<Inputs>;
type Look = Partial<Omit<ShownPicture, 'state'>>;

function picture(change: Change, unit: number, look: Look = {}): ShownPicture {
  const state = assemblyStateOf({ ...OPENING, ...change }, unit);
  return { state, small: false, closed: 0, turned: false, light: null, ...look };
}

const names = (change: Change, unit = 50, look: Look = {}): readonly PartId[] =>
  labelsOf(picture(change, unit, look));
const onPhone = (change: Change, unit = 50, look: Look = {}) =>
  names(change, unit, { ...look, small: true });

const GROUND: Change = { sight: 'ground', preset: 'ground' };
const TELESCOPE: Change = { sight: 'sun', preset: 'corona' };
const GLASSES = { ...OPENING.view, glasses: true };
const TRACK = { ...OPENING.view, track: true };

const PICTURES: readonly Change[] = [
  {},
  { distance: 'true' },
  { probeKm: 500 },
  { pinned: true, place: 'berlin' },
  { preset: 'track', view: TRACK },
  { preset: 'track', event: 'last', view: TRACK },
  ...MONTH_IDS.map((event) => ({ preset: 'months', event }) as const),
  GROUND,
  { ...GROUND, gaze: 'floor' },
  { ...GROUND, view: GLASSES },
  TELESCOPE,
  { ...TELESCOPE, preset: 'discs' },
  { ...TELESCOPE, view: GLASSES },
];

describe('the names in a picture', () => {
  it('are at most six on a wide stage, three on a small one, and never twice', () => {
    PICTURES.forEach((change) =>
      [0, 14, 26, 37, 41, 50, 59.5, 75, 100].forEach((unit) =>
        ([null, 'bead', 'diamond'] as const).forEach((light) => {
          const wide = names(change, unit, { light });
          const small = onPhone(change, unit, { light });
          expect(wide.length).toBeLessThanOrEqual(6);
          expect(small.length).toBeLessThanOrEqual(3);
          expect(new Set(wide).size).toBe(wide.length);
          expect(wide).toEqual(expect.arrayContaining([...small]));
        }),
      ),
    );
  });

  it('name the dark spot only while it is on the Earth', () => {
    expect(names({}, 2)).not.toContain('spot');
    expect(onPhone({}, 50)).toEqual(['moon', 'spot']);
    expect(names({ preset: 'track', event: 'feb6' })).not.toContain('spot');
  });

  it('name the chosen month once', () => {
    const months = (event: Inputs['event']) => names({ preset: 'months', event });
    expect(months('aug2')).toContain('moonFebruary');
    expect(months('aug2')).not.toContain('moonAugust');
    expect(months('feb6')).not.toContain('moonFebruary');
    expect(months('oct29')).not.toContain('earth');
    expect(months('oct29')).toEqual(expect.arrayContaining(['moon', 'moonFebruary', 'moonAugust']));
  });

  it('name the tracks with their toggle, and the spot beside a pin only when it is away', () => {
    expect(names({ preset: 'track' }, 40)).toEqual(['spot']);
    expect(names({ preset: 'track', view: TRACK }, 40)).toEqual(['spot', 'trackNow', 'trackLast']);
    const pinned: Change = { pinned: true, place: 'luxor' };
    expect(names(pinned, 49.6)).toEqual(['pinLuxor']);
    expect(names(pinned, 30)).toEqual(['pinLuxor', 'spot']);
  });

  it('name the planets once they are out, and the rest of the sky when the reader turns', () => {
    expect(names(GROUND, 26)).toEqual(['groundSun', 'lighthouse', 'morocco', 'spain']);
    expect(names(GROUND, 50)).toEqual(expect.arrayContaining(['glow', 'venus', 'jupiter']));
    expect(names(GROUND, 50)).not.toContain('sirius');
    expect(names(GROUND, 50, { turned: true })).toContain('sirius');
    expect(onPhone(GROUND, 50)).toEqual(['glow', 'jupiter']);
  });

  it('name nothing where there is nothing to see', () => {
    expect(names({ ...GROUND, view: GLASSES }, 30)).toEqual(['groundSun']);
    expect(names({ ...GROUND, view: GLASSES }, 50)).toEqual([]);
    expect(names({ ...GROUND, gaze: 'floor' }, 22)).toEqual(['crescents']);
    expect(names({ ...GROUND, gaze: 'floor' }, 50)).toEqual([]);
    expect(names({ ...TELESCOPE, view: GLASSES }, 50)).toEqual([]);
  });

  it('name the last light at the rim, and the pink rim beside no diamond', () => {
    expect(names(TELESCOPE, 37, { light: 'bead' })).toEqual(['bead', 'pinkRim']);
    expect(onPhone(TELESCOPE, 37)).toEqual([]);
    expect(names(TELESCOPE, 39.5, { light: 'diamond' })).toContain('diamond');
    expect(names(TELESCOPE, 39.5, { light: 'diamond' })).not.toContain('pinkRim');
    expect(names(TELESCOPE, 50)).toEqual(['corona', 'streamer', 'prominence', 'pinkRim']);
    expect(names({ ...TELESCOPE, exposure: 1 }, 50)).not.toContain('streamer');
  });
});

describe('the names on the stage', () => {
  function presented() {
    const setWanted = vi.fn<(wanted: ReadonlySet<string>) => void>();
    const labels = new PresentLabels({ setWanted });
    const last = () => [...(setWanted.mock.lastCall?.[0] ?? [])];
    return { labels, setWanted, last };
  }

  it('follow the picture, and wait behind the curtain', () => {
    const { labels, setWanted, last } = presented();
    labels.setWanted(new Set(['moon']));
    labels.refresh(picture(TELESCOPE, 50));
    expect(last()).toEqual(['corona', 'streamer', 'prominence', 'pinkRim']);
    const calls = setWanted.mock.calls.length;
    labels.refresh(picture(TELESCOPE, 51));
    expect(setWanted).toHaveBeenCalledTimes(calls);
    labels.refresh(picture(TELESCOPE, 51, { closed: 0.4 }));
    expect(last()).toEqual([]);
  });

  it('go when the reader turns them off, and before there is a picture', () => {
    const { labels, last } = presented();
    labels.refresh(null);
    labels.setWanted(new Set(['moon']));
    expect(last()).toEqual([]);
    labels.refresh(picture({}, 30));
    expect(last()).not.toEqual([]);
    labels.setWanted(new Set());
    expect(last()).toEqual([]);
  });
});
