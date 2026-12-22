const PLACEHOLDER = /\{\{|\}\}/;

export function fill(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => values[name] ?? '');
}

export function isFilled(text: string | null | undefined): boolean {
  return Boolean(text?.trim()) && !PLACEHOLDER.test(text ?? '');
}

export function chapter(preset: string, body: readonly string[]): string {
  return `<section class="chapter" data-preset="${preset}">${body.join('')}</section>`;
}

export function chips(action: string, values: readonly string[]): string {
  const buttons = values.map(
    (value) =>
      `<button type="button" class="chip" data-action="${action}" data-value="${value}">${value}</button>`,
  );
  return `<div class="chip-row" role="group">${buttons.join('')}</div>`;
}

export function readouts(ids: readonly string[]): string {
  const rows = ids.map(
    (id) => `<div><dt>${id}</dt><dd class="number" data-readout="${id}"></dd></div>`,
  );
  return `<dl class="readouts">${rows.join('')}</dl>`;
}

export function readout(id: string): string | null | undefined {
  return document.querySelector(`[data-readout="${id}"]`)?.textContent;
}

function chip(action: string, value: string): HTMLElement | null {
  return document.querySelector(`[data-action="${action}"][data-value="${value}"]`);
}

export function click(action: string, value: string): void {
  chip(action, value)?.click();
}

export function pressed(action: string, value: string): string | null | undefined {
  return chip(action, value)?.getAttribute('aria-pressed');
}

export function slide(control: string, value: number): void {
  const input = document.querySelector<HTMLInputElement>(`[data-control="${control}"]`);
  if (!input) throw new Error(`No control ${control}`);
  input.value = String(value);
  input.dispatchEvent(new Event('input'));
}
