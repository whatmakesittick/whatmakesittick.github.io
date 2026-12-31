import { Object3D } from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { initI18n, setLanguage } from '@core/i18n';
import type { AssemblyState } from '../../ids';
import { buildRuler } from './ruler';
import { createPartContext } from './testing';

const context = createPartContext();
const saying = (kilometres: string) => () => Promise.resolve({ units: { kilometres } });

afterAll(() => context.tracker.dispose());

describe('the numbers on the ruler', () => {
  const ruler = buildRuler(context, new Object3D());
  const shown = () =>
    ruler.mesh.children
      .filter(({ visible }) => visible)
      .map((number) => (number as unknown as { element: HTMLElement }).element.textContent);

  beforeAll(async () => {
    await initI18n({ en: saying('{{value}} km'), uk: saying('{{value}} км') });
    await setLanguage('en');
  });

  it('count the kilometres of the column that is shown', () => {
    ruler.setState({ column: 'helens', look: 'whole' } as AssemblyState);
    expect(shown()).toEqual(['10 km', '20 km']);
    ruler.setState({ column: 'pinatubo', look: 'whole' } as AssemblyState);
    expect(shown()).toEqual(['10 km', '20 km', '30 km']);
  });

  it('follow the language', async () => {
    await setLanguage('uk');
    expect(shown()[0]).toBe('10 км');
    await setLanguage('en');
    expect(shown()[0]).toBe('10 km');
  });
});
