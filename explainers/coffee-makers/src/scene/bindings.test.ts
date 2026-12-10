import { describe, expect, it, vi } from 'vitest';
import { MACHINE_NAME_PARTS } from '../ids';
import type { PartId } from '../ids';
import { createCoffeeStore } from '../state';
import { machineLabelPolicy } from './bindings';

function fakeInner() {
  return { setWanted: vi.fn(), dispose: vi.fn() };
}

const SHARED: readonly PartId[] = ['mokaBoiler', 'dripHeater', 'espressoPump'];

describe('machineLabelPolicy', () => {
  it('passes only the chosen machine parts and the machine names', () => {
    const store = createCoffeeStore();
    store.getState().setMachine('drip');
    const inner = fakeInner();
    const policy = machineLabelPolicy(inner, store);
    policy.setWanted(new Set<string>(SHARED), new Set<string>(['mokaBoiler', 'dripHeater']));
    const [wanted, pinned] = inner.setWanted.mock.calls.at(-1) as [Set<string>, Set<string>];
    expect(wanted).toEqual(new Set(['dripHeater']));
    expect(pinned).toEqual(new Set(['dripHeater']));
    policy.setWanted(new Set<string>(Object.values(MACHINE_NAME_PARTS)), new Set<string>());
    const [names] = inner.setWanted.mock.calls.at(-1) as [Set<string>];
    expect(names).toEqual(new Set(Object.values(MACHINE_NAME_PARTS)));
  });

  it('applies again when the machine changes', () => {
    const store = createCoffeeStore();
    const inner = fakeInner();
    const policy = machineLabelPolicy(inner, store);
    policy.setWanted(new Set<string>(SHARED), new Set<string>());
    inner.setWanted.mockClear();
    store.getState().setMachine('espresso');
    expect(inner.setWanted).toHaveBeenCalledTimes(1);
    const [wanted] = inner.setWanted.mock.calls[0] as [Set<string>];
    expect(wanted).toEqual(new Set(['espressoPump']));
  });

  it('unsubscribes and disposes the inner policy', () => {
    const store = createCoffeeStore();
    const inner = fakeInner();
    const policy = machineLabelPolicy(inner, store);
    policy.dispose();
    inner.setWanted.mockClear();
    store.getState().setMachine('drip');
    expect(inner.setWanted).not.toHaveBeenCalled();
    expect(inner.dispose).toHaveBeenCalledTimes(1);
  });
});
