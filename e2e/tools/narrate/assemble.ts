import type { NarratedBlock, SentenceSpan } from '../../../src/core/narration/track.ts';
import { digest } from '../../../src/core/narration/track.ts';
import type { TextSpan } from './sentences.ts';
import { secondsOf, silence } from './wave.ts';
import type { Clip } from './wave.ts';

export const PAUSES = { lead: 0.25, sentence: 0.34, block: 0.72, tail: 0.5 } as const;

const MILLISECONDS = 1000;

export interface SpokenBlock {
  key: string;
  text: string;
  sentences: readonly TextSpan[];
  clips: readonly Clip[];
  english?: readonly number[];
}

export interface AssembledChapter {
  clip: Clip;
  seconds: number;
  blocks: NarratedBlock[];
}

function rounded(seconds: number): number {
  return Math.round(seconds * MILLISECONDS) / MILLISECONDS;
}

export function assembleChapter(blocks: readonly SpokenBlock[]): AssembledChapter {
  const first = blocks[0]?.clips[0];
  if (!first) throw new Error('a chapter needs at least one sentence');
  const { sampleRate } = first;
  const parts: Buffer[] = [silence(PAUSES.lead, sampleRate)];
  let clock = PAUSES.lead;
  const pause = (seconds: number) => {
    parts.push(silence(seconds, sampleRate));
    clock += seconds;
  };
  const narrated = blocks.map(({ key, text, sentences, clips, english }, blockIndex) => {
    if (blockIndex > 0) pause(PAUSES.block);
    const spans = sentences.map(({ start, end }, index): SentenceSpan => {
      const clip = clips[index];
      if (clip.sampleRate !== sampleRate) throw new Error(`${key}: mixed sample rates`);
      if (index > 0) pause(PAUSES.sentence);
      const from = clock;
      parts.push(clip.samples);
      clock += secondsOf(clip);
      return [start, end, rounded(from), rounded(clock)];
    });
    return { key, digest: digest(text), sentences: spans, ...(english && { english }) };
  });
  pause(PAUSES.tail);
  return {
    clip: { sampleRate, samples: Buffer.concat(parts) },
    seconds: rounded(clock),
    blocks: narrated,
  };
}
