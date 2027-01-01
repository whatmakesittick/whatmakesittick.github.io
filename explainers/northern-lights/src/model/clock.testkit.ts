import { NODES } from './clock';
import { linearCurve } from './curve';
import type { Key } from './curve';

export const unitAt = linearCurve(NODES.map(([unit, seconds]): Key => [seconds, unit]));
