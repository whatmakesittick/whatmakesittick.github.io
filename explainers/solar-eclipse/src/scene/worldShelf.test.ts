import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OPENING, assemblyStateOf } from '../model';
import { fakeWorlds } from './fakeWorlds.testkit';
import { WorldShelf } from './worldShelf';
import type { WorldResources } from './worlds';

const worlds = vi.hoisted(() => ({ fake: null as ReturnType<typeof fakeWorlds> | null }));

vi.mock('./worlds', () => {
  const forward =
    (name: string) =>
    (...args: unknown[]) =>
      (worlds.fake?.module as Record<string, (...args: unknown[]) => unknown>)[name](...args);
  return Object.fromEntries(
    ['openSpace', 'openGround', 'openSun', 'loadSpaceMaps', 'loadRim'].map((name) => [
      name,
      forward(name),
    ]),
  );
});

const RESOURCES = {} as WorldResources;

describe('the shelf of the three worlds', () => {
  let fake: ReturnType<typeof fakeWorlds>;
  beforeEach(() => {
    fake = fakeWorlds();
    worlds.fake = fake;
  });
  afterEach(() => vi.useRealTimers());

  it('opens a world once, hidden, and hangs it before it counts as ready', async () => {
    const hang = vi.fn(async () => expect(shelf.get('space')).toBeUndefined());
    const shelf = new WorldShelf(RESOURCES, hang);
    const state = assemblyStateOf(OPENING, 26);
    await Promise.all([shelf.open('space', state), shelf.open('space')]);
    expect(hang).toHaveBeenCalledOnce();
    expect(shelf.get('space')?.root.visible).toBe(false);
    expect(fake.opened.get('space')?.readings).toEqual([state.space]);
  });

  it('opens a world before the reader comes, with the picture of its chapter', async () => {
    const shelf = new WorldShelf(RESOURCES, async () => {});
    await shelf.open('ground', assemblyStateOf(OPENING, 26));
    await shelf.open('sun');
    expect(fake.opened.get('ground')?.views).toEqual(['horizon']);
    expect(fake.opened.get('sun')?.views).toEqual(['edge']);
  });

  it('shows a world only its own reading', async () => {
    const shelf = new WorldShelf(RESOURCES, async () => {});
    await shelf.open('ground');
    const state = assemblyStateOf({ ...OPENING, sight: 'ground', gaze: 'floor' }, 22);
    shelf.get('ground')?.show(state);
    expect(fake.opened.get('ground')?.readings.at(-1)).toBe(state.ground);
    expect(fake.opened.get('ground')?.views.at(-1)).toBe('floor');
    expect(() => shelf.get('ground')?.show(assemblyStateOf(OPENING, 26))).toThrow();
  });

  it('dresses only a space that is there', async () => {
    const shelf = new WorldShelf(RESOURCES, async () => {});
    await shelf.dress();
    expect(fake.dressed).not.toHaveBeenCalled();
    await shelf.open('space');
    await shelf.dress();
    expect(fake.dressed).toHaveBeenCalledOnce();
  });

  it('tries again some time after a lost connection', async () => {
    vi.useFakeTimers();
    const shelf = new WorldShelf(RESOURCES, async () => {});
    fake.gate.failing = true;
    const lost = expect(shelf.open('sun')).rejects.toThrow('no connection');
    await vi.runAllTimersAsync();
    await lost;
    fake.gate.failing = false;
    await shelf.open('sun');
    expect(shelf.get('sun')).toBeDefined();
  });

  it('throws away what it holds, and what comes too late', async () => {
    const shelf = new WorldShelf(RESOURCES, async () => {});
    await shelf.open('space');
    const late = shelf.open('ground');
    shelf.dispose();
    await late;
    expect(fake.opened.get('space')?.dispose).toHaveBeenCalledOnce();
    expect(fake.opened.get('ground')?.dispose).toHaveBeenCalledOnce();
    expect(shelf.get('ground')).toBeUndefined();
  });
});
