import type { RunChoices, RunReading, WingReading } from '../ids';
import { repairClock } from './clock';
import { heatGlow, temperatureFor, wingHeat } from './heat';
import { jointAngle } from './joint';
import { interpolateKnots } from './knots';
import type { Side } from './layout';
import { RADIATED, loopsAt } from './loops';
import { orbitAt } from './orbit';
import { phaseAt } from './phases';
import { repairAt } from './repair';

function wingAt(side: Side, phase: number, choices: RunChoices): WingReading {
  const { radiatorTemperature, turning } = choices;
  const temperature =
    radiatorTemperature ?? temperatureFor(interpolateKnots(RADIATED[side], phase));
  const { sent, net } = wingHeat(temperature);
  return {
    joint: jointAngle(side, phase, turning),
    temperature,
    sent,
    net,
    glow: heatGlow(net),
  };
}

export function runAt(phase: number, choices: RunChoices): RunReading {
  return {
    phase,
    phaseId: phaseAt(phase),
    clock: repairClock(phase),
    orbit: orbitAt(phase),
    loops: loopsAt(phase),
    wings: {
      port: wingAt('port', phase, choices),
      starboard: wingAt('starboard', phase, choices),
    },
    repair: repairAt(phase),
  };
}
