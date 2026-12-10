import { describe, expect, it } from 'vitest';
import { MACHINE_IDS } from '../ids';
import { resolveRegion } from './controller';

describe('resolveRegion', () => {
  it('maps the machine view to the chosen machine region', () => {
    MACHINE_IDS.forEach((machine) => expect(resolveRegion('machine', { machine })).toBe(machine));
  });

  it('maps the bed view to the bed of the chosen machine', () => {
    expect(resolveRegion('bed', { machine: 'moka' })).toBe('mokaBed');
    expect(resolveRegion('bed', { machine: 'drip' })).toBe('dripBed');
    expect(resolveRegion('bed', { machine: 'espresso' })).toBe('espressoBed');
  });

  it('maps the cups view to the vessel of the chosen machine', () => {
    expect(resolveRegion('cups', { machine: 'moka' })).toBe('mokaCup');
    expect(resolveRegion('cups', { machine: 'drip' })).toBe('dripCup');
    expect(resolveRegion('cups', { machine: 'espresso' })).toBe('espressoCup');
  });

  it('passes the counter through', () => {
    expect(resolveRegion('counter', { machine: 'drip' })).toBe('counter');
  });
});
