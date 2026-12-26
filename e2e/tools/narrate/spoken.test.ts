import { describe, expect, it } from 'vitest';
import { spokenForm } from './spoken.ts';

describe('spokenForm', () => {
  it('says units as words', () => {
    expect(spokenForm('about 2,400 km from Ireland', 'en')).toBe(
      'about 2,400 kilometres from Ireland',
    );
    expect(spokenForm('It measures 59 by 38 cm and weighs 2.9 kg.', 'en')).toBe(
      'It measures 59 by 38 centimetres and weighs 2.9 kilograms.',
    );
    expect(spokenForm('At about 27,000 km/h it takes 3.2 ms.', 'en')).toBe(
      'At about 27,000 kilometres per hour it takes 3.2 milliseconds.',
    );
  });

  it('says degrees, percent and times as words', () => {
    expect(spokenForm('tilted by 53°, only 0.4% of the Earth', 'en')).toBe(
      'tilted by 53 degrees, only 0.4 percent of the Earth',
    );
  });

  it('drops a unit that the text explains in brackets', () => {
    expect(spokenForm('about 50 milliseconds (ms), or less', 'en')).toBe(
      'about 50 milliseconds, or less',
    );
  });

  it('uses the singular for one', () => {
    expect(spokenForm('1 km up and 1 m wide', 'en')).toBe('1 kilometre up and 1 metre wide');
  });

  it('leaves a language without rules as written', () => {
    expect(spokenForm('близько 2400 км', 'uk')).toBe('близько 2400 км');
  });
});
