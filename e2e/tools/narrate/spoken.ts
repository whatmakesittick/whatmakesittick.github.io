type Rule = readonly [pattern: RegExp, spoken: string];

const UNIT_NOTES = /\s*\((?:ms|km|kg|cm|mm|m|s)\)/g;
const CURLY_APOSTROPHES = /[’‘]/g;

const ENGLISH: readonly Rule[] = [
  [UNIT_NOTES, ''],
  [/(\d)\s?km\/h\b/g, '$1 kilometres per hour'],
  [/(\d)\s?m\/s\b/g, '$1 metres per second'],
  [/(\d)\s?km\b/g, '$1 kilometres'],
  [/(\d)\s?cm\b/g, '$1 centimetres'],
  [/(\d)\s?mm\b/g, '$1 millimetres'],
  [/(\d)\s?kg\b/g, '$1 kilograms'],
  [/(\d)\s?ms\b/g, '$1 milliseconds'],
  [/(\d)\s?m\b/g, '$1 metres'],
  [/(\d)\s?°C/g, '$1 degrees Celsius'],
  [/(\d)\s?°/g, '$1 degrees'],
  [/(\d)\s?%/g, '$1 percent'],
  [/(\d)\s?×/g, '$1 times'],
  [/(?<![\d.,])1 (kilometre|centimetre|millimetre|kilogram|millisecond|metre|degree)s\b/g, '1 $1'],
  [CURLY_APOSTROPHES, "'"],
];

const RULES: Readonly<Record<string, readonly Rule[]>> = {
  en: ENGLISH,
};

export function spokenForm(text: string, language: string): string {
  const rules = RULES[language] ?? [];
  return rules.reduce(
    (spoken, [pattern, replacement]) => spoken.replace(pattern, replacement),
    text,
  );
}
