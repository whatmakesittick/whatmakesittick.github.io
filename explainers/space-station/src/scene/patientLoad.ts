export const RETRY_PAUSES_MS = [1_000, 4_000, 16_000] as const;

export class PatientLoad<T extends object> {
  private readonly load: () => Promise<T>;
  private readonly deliver: (value: T) => void;
  private retries = 0;
  private isAsking = false;
  private isOver = false;
  private pause: ReturnType<typeof setTimeout> | undefined;

  constructor(load: () => Promise<T>, deliver: (value: T) => void) {
    this.load = load;
    this.deliver = deliver;
  }

  ask(): void {
    if (this.isAsking || this.isOver) return;
    this.retries = 0;
    void this.attempt();
  }

  stop(): void {
    this.isOver = true;
    clearTimeout(this.pause);
  }

  private async attempt(): Promise<void> {
    clearTimeout(this.pause);
    this.isAsking = true;
    const value = await this.load().catch(() => null);
    this.isAsking = false;
    if (this.isOver) return;
    if (!value) {
      this.retryLater();
      return;
    }
    this.isOver = true;
    this.deliver(value);
  }

  private retryLater(): void {
    if (this.retries >= RETRY_PAUSES_MS.length) return;
    this.pause = setTimeout(() => void this.attempt(), RETRY_PAUSES_MS[this.retries]);
    this.retries += 1;
  }
}
