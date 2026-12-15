import type { AssemblyState, BatteryReading, FlightReading, MotorsChoice, RiderKg } from '../ids';
import { batteryAt, flightAt } from '../model';
import type { HoverboardState } from './store';

export type ReadingSource = Pick<HoverboardState, 'phase' | 'riderKg' | 'motors'>;

export interface LiveReading {
  flight: FlightReading;
  battery: BatteryReading;
}

interface Remembered {
  phase: number;
  riderKg: RiderKg;
  motors: MotorsChoice;
  reading: LiveReading;
}

let last: Remembered | null = null;

function isRemembered({ phase, riderKg, motors }: ReadingSource): boolean {
  return last?.phase === phase && last.riderKg === riderKg && last.motors === motors;
}

export function liveReading(source: ReadingSource): Readonly<LiveReading> {
  if (!last || !isRemembered(source)) {
    const { phase, riderKg, motors } = source;
    last = {
      phase,
      riderKg,
      motors,
      reading: {
        flight: flightAt(phase, riderKg, motors),
        battery: batteryAt(phase, riderKg, motors),
      },
    };
  }
  return last.reading;
}

export type AssemblySource = ReadingSource & Pick<HoverboardState, 'playing' | 'view'>;

export function assemblyStateOf(state: AssemblySource): AssemblyState {
  const { phase, playing, riderKg, motors, view } = state;
  const { flight, battery } = liveReading(state);
  return { phase, playing, flight, battery, riderKg, motors, view };
}
