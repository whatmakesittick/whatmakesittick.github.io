import { describe, expect, it, vi } from 'vitest';
import { MACHINE_NAME_PARTS } from '../ids';
import type { PartId } from '../ids';
import { posesAt } from '../model/brew';
import { createCoffeeStore } from '../state';
import { DoubleBufferedAssemblyState, machineLabelPolicy } from './bindings';

function fakeInner() {
  return { setWanted: vi.fn(), dispose: vi.fn() };
}

const SHARED: readonly PartId[] = ['mokaBoiler', 'dripHeater', 'espressoPump'];

describe('DoubleBufferedAssemblyState', () => {
  it('hands over alternating objects carrying the machine and phase', () => {
    const store = createCoffeeStore({ phase: 100 });
    const buffers = new DoubleBufferedAssemblyState(store.getState());
    const first = buffers.handOver({ ...store.getState(), machine: 'drip', phase: 200 });
    const second = buffers.handOver({ ...store.getState(), machine: 'espresso', phase: 300 });
    const third = buffers.handOver({ ...store.getState(), machine: 'moka', phase: 400 });
    expect(second).not.toBe(first);
    expect(third).toBe(first);
    expect([first.machine, first.phase]).toEqual(['moka', 400]);
    expect([second.machine, second.phase]).toEqual(['espresso', 300]);
    expect(second.espresso).toEqual(posesAt(300).espresso);
  });
});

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
