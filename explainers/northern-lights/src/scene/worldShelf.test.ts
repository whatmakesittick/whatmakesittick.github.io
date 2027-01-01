import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OPENING, assemblyStateOf } from '../model';
import { fakeWorlds } from './fakeWorlds.testkit';
import { RETRY_MS, WorldShelf } from './worldShelf';
import type { WorldResources } from './worlds';

const worlds = vi.hoisted(() => ({ fake: null as ReturnType<typeof fakeWorlds> | null }));

vi.mock('./worlds', () => {
  const forward =
    (name: string) =>
    (...args: unknown[]) =>
      (worlds.fake?.module as unknown as Record<string, (...args: unknown[]) => unknown>)[name](
        ...args,
      );
  return Object.fromEntries(
    ['openGround', 'openOrbit', 'openField', 'loadStars'].map((name) => [name, forward(name)]),
  );
});

const RESOURCES = {} as WorldResources;
const NOWHERE = async () => {};

describe('the shelf of the three worlds', () => {
  let fake: ReturnType<typeof fakeWorlds>;
  beforeEach(() => {
    fake = fakeWorlds();
    worlds.fake = fake;
  });
  afterEach(() => vi.useRealTimers());

  it('opens a world once, hidden, and hangs it before it counts as ready', async () => {
    const hang = vi.fn(async () => expect(shelf.get('ground')).toBeUndefined());
    const shelf = new WorldShelf(RESOURCES, hang);
    const state = assemblyStateOf(OPENING, 52, true);
    await Promise.all([shelf.open('ground', state), shelf.open('ground')]);
    expect(hang).toHaveBeenCalledOnce();
    expect(shelf.get('ground')?.root.visible).toBe(false);
    expect(fake.opened.get('ground')?.states).toEqual([state]);
  });

  it('opens a world before the reader comes, with the picture of its chapter', async () => {
    const shelf = new WorldShelf(RESOURCES, NOWHERE);
    await shelf.open('orbit', assemblyStateOf(OPENING, 52, true));
    await shelf.open('field');
    expect(fake.opened.get('orbit')?.states[0]).toMatchObject({ sight: 'orbit', view: 'curtain' });
    expect(fake.opened.get('field')?.states[0]).toMatchObject({ sight: 'field', view: 'whole' });
  });

  it('hangs up the stars once, and only over a ground that is there', async () => {
    const shelf = new WorldShelf(RESOURCES, NOWHERE);
    await shelf.dress();
    expect(shelf.dressed).toBe(false);
    await shelf.open('ground');
    fake.gate.noStars = true;
    await expect(shelf.dress()).rejects.toThrow('no stars');
    expect(shelf.dressed).toBe(false);
    fake.gate.noStars = false;
    await shelf.dress();
    await shelf.dress();
    expect(shelf.dressed).toBe(true);
    expect(fake.dressed).toHaveBeenCalledOnce();
  });

  it('tries again some time after a lost connection', async () => {
    vi.useFakeTimers();
    const shelf = new WorldShelf(RESOURCES, NOWHERE);
    fake.gate.failing = true;
    const lost = expect(shelf.open('field')).rejects.toThrow('no connection');
    await vi.advanceTimersByTimeAsync(RETRY_MS - 1);
    void shelf.open('field').catch(() => undefined);
    expect(fake.module.openField).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1);
    await lost;
    fake.gate.failing = false;
    await shelf.open('field');
    expect(shelf.get('field')).toBeDefined();
  });

  it('throws away what it holds, and what comes too late', async () => {
    const shelf = new WorldShelf(RESOURCES, NOWHERE);
    await shelf.open('ground');
    const late = shelf.open('orbit');
    shelf.dispose();
    await late;
    expect(fake.opened.get('ground')?.dispose).toHaveBeenCalledOnce();
    expect(fake.opened.get('orbit')?.dispose).toHaveBeenCalledOnce();
    expect(shelf.get('orbit')).toBeUndefined();
  });
});
