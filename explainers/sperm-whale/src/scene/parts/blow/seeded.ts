const HASH_SCALE = 43758.5453;
const HASH_SALT = 12.9898;
const HASH_SALT_B = 78.233;

export function hash01(a: number, b = 0): number {
  const value = Math.sin(a * HASH_SALT + b * HASH_SALT_B) * HASH_SCALE;
  return value - Math.floor(value);
}
