import { describe, expect, it, vi } from 'vitest';
import type { PartId, PresetId } from '../ids';
import { PRESETS } from '../state';
import { DETAIL_IDS } from './parts/detail';
import type { DetailId } from './parts/detail';
import { PresentLabels, partsInPicture } from './presentLabels';
import { assemblyStateAt } from './testing';

const EVERYTHING: ReadonlySet<DetailId> = new Set(DETAIL_IDS);
const NOTHING: ReadonlySet<DetailId> = new Set();

function shown(preset: PresetId, phase: number, arrived = EVERYTHING): PartId[] {
  const present = partsInPicture(assemblyStateAt(preset, phase), arrived);
  return PRESETS[preset].labels.filter((id) => present.includes(id));
}

describe('present labels', () => {
  it('names the pump module until it is parked, then the spare, then the pump again', () => {
    expect(shown('swap', 76)).toContain('pumpModule');
    expect(shown('swap', 90)).not.toContain('pumpModule');
    expect(shown('swap', 100)).toContain('sparePump');
    expect(shown('swap', 100)).not.toContain('pumpModule');
    expect(shown('swap', 116)).toEqual(['pumpModule', 'fluidLines']);
  });

  it('never shows more than four labels at once', () => {
    for (let phase = 0; phase <= 126; phase += 0.5)
      (['flask', 'wall', 'box', 'shine', 'down', 'swap'] as const).forEach((preset) =>
        expect(shown(preset, phase).length, `${preset} at ${phase}`).toBeLessThanOrEqual(4),
      );
  });

  it('follows the water at the wall, and names the dark rack and both exchangers without loop B', () => {
    expect(shown('wall', 21)).toEqual(['coldPlate', 'waterLoop', 'exchangerB', 'loopB']);
    expect(shown('wallView', 63)).toEqual(['rack', 'exchangerA', 'exchangerB', 'loopB']);
    expect(shown('wall', 124)).toEqual(shown('wall', 21));
  });

  it('names no close part before the close parts are there', () => {
    expect(shown('box', 17, NOTHING)).toEqual([]);
    expect(shown('down', 60, NOTHING)).toEqual(['modules']);
    expect(shown('flask', 0, NOTHING)).toEqual(PRESETS.flask.labels);
  });

  it('names what has arrived while the other file is still missing', () => {
    expect(shown('box', 17, new Set(['site']))).toEqual(shown('box', 17));
    expect(shown('wall', 21, new Set(['site']))).toEqual([]);
    expect(shown('wall', 21, new Set(['inside']))).toEqual(shown('wall', 21));
    expect(shown('swap', 80, new Set(['inside']))).toEqual(['pumpModule', 'arm']);
  });

  it('names nothing behind closed walls', () => {
    const { run, look, view } = assemblyStateAt('box', 17);
    const closed = { run, look, view: { ...view, walls: true } };
    expect(partsInPicture(closed, EVERYTHING)).not.toContain('tank');
    expect(partsInPicture(closed, EVERYTHING)).toContain('exchangerB');
  });

  it('passes on only what the chapter wants and the picture shows', () => {
    const policy = { setWanted: vi.fn() };
    const labels = new PresentLabels(policy);
    const wanted = new Set(['truss', 'pump']);
    labels.setWanted(wanted, wanted);
    labels.refresh(['pump', 'arm']);
    expect(policy.setWanted.mock.lastCall?.[0]).toEqual(new Set(['pump']));
    policy.setWanted.mockClear();
    labels.refresh(['pump', 'arm']);
    expect(policy.setWanted).not.toHaveBeenCalled();
  });
});
