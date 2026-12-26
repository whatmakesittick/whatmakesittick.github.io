export function remembered<Inputs extends readonly unknown[], Value>(
  read: (...inputs: Inputs) => Value,
): (...inputs: Inputs) => Value {
  let last: { readonly inputs: Inputs; readonly value: Value } | null = null;
  return (...inputs) => {
    if (!last || inputs.some((input, index) => input !== last?.inputs[index])) {
      last = { inputs, value: read(...inputs) };
    }
    return last.value;
  };
}
