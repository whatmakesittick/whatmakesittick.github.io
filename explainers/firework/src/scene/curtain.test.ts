import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { Curtain } from './curtain';

describe('curtain', () => {
  it('covers the picture of the reader and no other', () => {
    const [reader, other] = [new PerspectiveCamera(), new PerspectiveCamera()];
    const { mesh } = new Curtain(reader);
    expect(reader.layers.test(mesh.layers)).toBe(true);
    expect(other.layers.test(mesh.layers)).toBe(false);
  });

  it('is drawn only while it is closed a little', () => {
    const curtain = new Curtain(new PerspectiveCamera());
    expect(curtain.mesh.visible).toBe(false);
    curtain.close(0.3);
    expect(curtain.mesh.visible).toBe(true);
    curtain.close(0);
    expect(curtain.mesh.visible).toBe(false);
  });
});
