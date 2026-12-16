export function inject(source: string, anchor: string, addition: string, replace = false): string {
  if (!source.includes(anchor)) throw new Error(`shader anchor missing: ${anchor}`);
  return source.replace(anchor, replace ? addition : `${anchor}\n${addition}`);
}

export function before(source: string, anchor: string, addition: string): string {
  return inject(source, anchor, `${addition}\n${anchor}`, true);
}
