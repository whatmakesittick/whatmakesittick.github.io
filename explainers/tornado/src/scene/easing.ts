import { lerp } from '@core/math';

type Numbers = number | readonly Numbers[] | { readonly [name: string]: Numbers };

const SETTLED = 0.0005;

function mixed(from: Numbers, to: Numbers, share: number): Numbers {
  if (typeof from === 'number') return lerp(from, to as number, share);
  if (Array.isArray(from))
    return from.map((value, at) => mixed(value, (to as Numbers[])[at], share));
  const goal = to as Record<string, Numbers>;
  return Object.fromEntries(
    Object.entries(from).map(([name, value]) => [name, mixed(value, goal[name], share)]),
  );
}

function isNear(from: Numbers, to: Numbers): boolean {
  if (typeof from === 'number')
    return Math.abs(from - (to as number)) <= SETTLED * Math.max(1, Math.abs(to as number));
  const goal = to as Record<string, Numbers>;
  return Object.entries(from).every(([name, value]) => isNear(value, goal[name]));
}

export class Eased<State extends object> {
  private goal: State;
  private shown: State;
  private readonly seconds: number;

  constructor(first: State, seconds: number) {
    this.goal = first;
    this.shown = first;
    this.seconds = seconds;
  }

  get now(): State {
    return this.shown;
  }

  get ahead(): State {
    return this.goal;
  }

  aim(goal: State): void {
    const same = isNear(this.shown as unknown as Numbers, goal as unknown as Numbers);
    this.goal = same ? this.shown : goal;
  }

  update(deltaSeconds: number): boolean {
    if (this.shown === this.goal) return false;
    const [from, to] = [this.shown, this.goal] as unknown as [Numbers, Numbers];
    const share = this.seconds > 0 ? 1 - Math.exp(-deltaSeconds / this.seconds) : 1;
    const next = mixed(from, to, share);
    this.shown = isNear(next, to) ? this.goal : (next as unknown as State);
    return true;
  }
}
