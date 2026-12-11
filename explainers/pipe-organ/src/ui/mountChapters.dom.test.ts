import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { mountActions } from '@core/ui/actions';
import { createPipeOrganStore } from '../state';
import type { PipeOrganStore } from '../state';
import { CHAPTER_ACTIONS } from './actions';
import { mountPipeOrganUi } from './mountChapters';
import { TEST_LOCALE, initTestLocale, isFilled } from './testing';
import PAGE from '../../chapters.html?raw';

const { chapters } = TEST_LOCALE;

function text(selector: string): string | undefined {
  return document.querySelector(selector)?.textContent?.trim();
}

function readout(id: string): string | undefined {
  return text(`[data-readout="${id}"]`);
}

function click(action: string, value: string): void {
  document.querySelector<HTMLElement>(`[data-action="${action}"][data-value="${value}"]`)?.click();
}

function slide(id: string, value: number): void {
  const input = document.querySelector<HTMLInputElement>(`#${id}`);
  if (!input) throw new Error('No range');
  input.value = String(value);
  input.dispatchEvent(new Event('input'));
}

describe('chapter widgets', () => {
  let store: PipeOrganStore;
  let dispose: () => void;

  beforeAll(() => initTestLocale());

  beforeEach(() => {
    document.body.innerHTML = PAGE;
    store = createPipeOrganStore({ playing: false, phase: 700 });
    dispose = mountPipeOrganUi(document, store);
    mountActions(document, store, CHAPTER_ACTIONS);
  });

  afterEach(() => dispose());

  it('fills every readout with a finished text', () => {
    const nodes = [...document.querySelectorAll('[data-readout]')];
    expect(nodes).toHaveLength(16);
    nodes.forEach((node) => expect(isFilled(node.textContent), node.outerHTML).toBe(true));
  });

  it('follows the wind pressure slider and the blower', () => {
    expect([readout('windPascals'), readout('bellowsLoad'), readout('jetSpeed')]).toEqual([
      '690 Pa',
      '42 kg',
      'up to about 34 m/s',
    ]);
    slide('wind-pressure', 130);
    expect(readout('bellowsLoad')).toBe('78 kg');
    expect(text('output[for="wind-pressure"]')).toBe('130 mm');
    click('blower', 'off');
    expect(readout('jetSpeed')).toBe('up to about 0 m/s');
  });

  it('follows the key through the action', () => {
    expect([readout('keyTravel'), readout('palletGap'), readout('fingerForce')]).toEqual([
      '9 mm',
      '7 mm',
      'about 75 g',
    ]);
    store.getState().setPhase(0);
    expect(readout('keyTravel')).toBe('0 mm');
    expect(readout('fingerForce')).toBe('about 0 g');
  });

  it('reads the mouth pipe', () => {
    expect(readout('pipeStage')).toBe(chapters.pipe.stages.steady);
    expect(readout('buildTime')).toBe('about 380 ms');
    expect(readout('toneShare')).toBe('100 %');
    store.getState().setStops(['trumpet8']);
    expect(readout('buildTime')).toBe(chapters.pipe.noFlue);
    expect(readout('pipeStage')).toBe(chapters.pipe.stages.noFlue);
  });

  it('follows the note slider and the pipe chips', () => {
    expect([readout('notePitch'), readout('openLength'), readout('stoppedLength')]).toEqual([
      '131 Hz',
      '1.2 m',
      '59 cm',
    ]);
    slide('organ-note', 36);
    expect(text('output[for="organ-note"]')).toBe('C2');
    expect(readout('openLength')).toBe('2.5 m');
    click('pipe', 'gedackt8');
    expect(readout('pipeCaption')).toBe(chapters.length.captions.gedackt8);
    store.getState().setStops([]);
    expect(readout('pipeCaption')).toBe(chapters.length.captions.other);
  });

  it('counts the pipes the drawn stops give the key', () => {
    expect([readout('stopPipeCount'), readout('stopPitches')]).toEqual(['1', '131 Hz']);
    expect(readout('mixtureRanks')).toBe('2′ + 1⅓′ + 1′');
    click('stopOctave4', 'octave4');
    click('stopGedackt8', 'gedackt8');
    expect(readout('stopPipeCount')).toBe('3');
    expect(readout('stopPitches')).toBe('131 · 262 Hz');
    store.getState().setStops([]);
    expect(readout('stopPipeCount')).toBe(chapters.stops.none);
    expect(readout('stopPitches')).toBe(chapters.stops.none);
  });

  it('marks the pressed chips', () => {
    click('key', 'hold');
    const pressed = [...document.querySelectorAll('[data-action][aria-pressed="true"]')].map(
      (node) => `${node.getAttribute('data-action')}:${node.getAttribute('data-value')}`,
    );
    expect(pressed).toEqual(
      expect.arrayContaining(['key:hold', 'sound:off', 'blower:on', 'pipe:principal8']),
    );
  });
});
