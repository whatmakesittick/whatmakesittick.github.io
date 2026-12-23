export class DoubleBuffer<State, Source> {
  private readonly write: (free: State, source: Source) => State;
  private held: State;
  private free: State;

  constructor(create: () => State, write: (free: State, source: Source) => State) {
    this.write = write;
    this.held = create();
    this.free = create();
  }

  get current(): State {
    return this.held;
  }

  handOver(source: Source): State {
    const next = this.write(this.free, source);
    this.free = this.held;
    this.held = next;
    return next;
  }
}
