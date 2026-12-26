export interface TextSpan {
  start: number;
  end: number;
  text: string;
}

export function splitSentences(text: string, language: string): TextSpan[] {
  const segmenter = new Intl.Segmenter(language, { granularity: 'sentence' });
  return [...segmenter.segment(text)].flatMap(({ segment, index }) => {
    const trimmed = segment.trimEnd();
    const lead = trimmed.length - trimmed.trimStart().length;
    if (trimmed.length === lead) return [];
    return [{ start: index + lead, end: index + trimmed.length, text: trimmed.slice(lead) }];
  });
}
