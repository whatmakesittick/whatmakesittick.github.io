import type { KitBuilder } from '../moduleKit';
import { dockingAdapter } from './adapters';
import { destiny } from './destiny';
import { gyroTruss } from './gyroTruss';
import { columbus, harmony } from './harmony';
import { kibo } from './kibo';
import { beam, bishop, cupola, leonardo, tranquility } from './tranquility';
import { quest, unity } from './unity';

export const US_MODULES: readonly KitBuilder[] = [
  harmony,
  (kit) => dockingAdapter(kit, 'forwardAdapter', true),
  (kit) => dockingAdapter(kit, 'zenithAdapter', true),
  (kit) => dockingAdapter(kit, 'aftAdapter', false),
  columbus,
  kibo,
  destiny,
  unity,
  quest,
  tranquility,
  cupola,
  leonardo,
  beam,
  bishop,
  gyroTruss,
];
