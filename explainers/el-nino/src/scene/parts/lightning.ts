import { FULL_TURN, smoothstep } from '@core/math';
import { seededRandom } from '@core/random';
import type { Vector4 } from 'three';
import { TOWERS } from '../constants';
import type { CloudHome } from './cloudHomes';

const LEAST_REST_S = 3.4;
const MORE_REST_S = 3.8;
const FLASH_S = 1.1;
const RISE_SHARE = 0.16;
const SEED = 7;

export interface Lightning {
  update(deltaSeconds: number, homes: readonly CloudHome[]): void;
}

function strengthAt(share: number): number {
  return smoothstep(share, 0, RISE_SHARE) * (1 - smoothstep(share, RISE_SHARE, 1));
}

export function createLightning(flash: Vector4): Lightning {
  const random = seededRandom(SEED);
  let wait = LEAST_REST_S * random();
  let since = FLASH_S;
  let tower = 0;
  let height = 0.5;
  let turn = 0;
  const strike = () => {
    since = 0;
    wait = LEAST_REST_S + MORE_REST_S * random();
    tower = Math.floor(random() * TOWERS);
    height = 0.2 + 0.4 * random();
    turn = random() * FULL_TURN;
  };
  return {
    update(deltaSeconds, homes) {
      since += deltaSeconds;
      wait -= deltaSeconds;
      if (wait <= 0) strike();
      const { x, y, z, foot, height: tall } = homes[tower];
      const reach = foot * 0.3;
      flash.set(
        x + Math.cos(turn) * reach,
        y + tall * height,
        z + Math.sin(turn) * reach + reach,
        since < FLASH_S ? strengthAt(since / FLASH_S) : 0,
      );
    },
  };
}
