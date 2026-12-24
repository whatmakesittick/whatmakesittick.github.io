export type Numbers<Name extends string> = Readonly<Record<Name, { value: number }>>;

export function numbers<Name extends string>(start: Readonly<Record<Name, number>>): Numbers<Name> {
  const entries = Object.entries<number>(start).map(([name, value]) => [name, { value }]);
  return Object.fromEntries(entries) as Numbers<Name>;
}

export function give<Name extends string>(
  uniforms: Numbers<Name>,
  values: Readonly<Partial<Record<Name, number>>>,
): void {
  Object.entries<number | undefined>(values).forEach(([name, value]) => {
    if (value !== undefined) uniforms[name as Name].value = value;
  });
}
