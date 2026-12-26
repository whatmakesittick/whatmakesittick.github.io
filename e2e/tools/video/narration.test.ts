import { describe, expect, it } from 'vitest';
import { alignedWords, estimatedWords, takeFor } from './narration.ts';
import { parseScript } from './storyboard.ts';

describe('alignedWords', () => {
  it('joins the timed characters into words', () => {
    const characters = [...'A spark.'];
    const words = alignedWords({
      characters,
      character_start_times_seconds: characters.map((_, index) => index / 10),
      character_end_times_seconds: characters.map((_, index) => (index + 1) / 10),
    });
    expect(words).toEqual([
      { text: 'A', start: 0, end: 0.1 },
      { text: 'spark.', start: 0.2, end: 0.8 },
    ]);
  });
});

describe('estimatedWords', () => {
  const words = estimatedWords('One. The piston drops', 4);

  it('fills the whole take without gaps', () => {
    expect(words[0].start).toBe(0);
    expect(words.at(-1)?.end).toBeCloseTo(4);
    expect(words[1].start).toBe(words[0].end);
  });

  it('gives a word that ends a sentence a longer share', () => {
    const [one, the] = words;
    expect(one.end - one.start).toBeGreaterThan(the.end - the.start);
  });
});

describe('takeFor', () => {
  const voiceOf = (voice?: unknown) =>
    parseScript({ slug: 'engine', voice, shots: [{ id: 'open', seconds: 1 }] }).voice;

  it('keeps the names of the takes that are already paid for', () => {
    const voice = voiceOf({ provider: 'elevenlabs', voiceId: 'voice-id', languageCode: 'uk' });
    expect(takeFor('Hello.', voice, 'voice').audio).toBe('voice/1aca090a31bdc30a.mp3');
    expect(takeFor('Hello.', voiceOf(), 'voice').audio).toBe('voice/b5befca28d217e87.wav');
  });

  it('names a piper take after its model and speed', () => {
    const cori = voiceOf({ provider: 'piper', model: 'cori.onnx' });
    const audio = takeFor('Hello.', cori, 'voice').audio;
    expect(audio).toMatch(/\.wav$/);
    for (const change of [{ model: 'alan.onnx' }, { speed: 1.1 }]) {
      const other = voiceOf({ provider: 'piper', model: 'cori.onnx', ...change });
      expect(takeFor('Hello.', other, 'voice').audio).not.toBe(audio);
    }
  });

  it('names a take after the line and the voice', () => {
    const voice = voiceOf();
    expect(takeFor('Hello.', voice, 'voice')).not.toEqual(takeFor('Goodbye.', voice, 'voice'));
    expect(takeFor('Hello.', voice, 'voice')).not.toEqual(
      takeFor('Hello.', voiceOf({ provider: 'say', rate: 190 }), 'voice'),
    );
  });
});
