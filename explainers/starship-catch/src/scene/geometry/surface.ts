import { MOUNT_LOOK } from '../constants';

export function surfaceHeightAt(x: number, z: number): number {
  const onDeck = Math.abs(x) <= MOUNT_LOOK.deckHalf && Math.abs(z) <= MOUNT_LOOK.deckHalf;
  return onDeck ? MOUNT_LOOK.deckTop : 0;
}
