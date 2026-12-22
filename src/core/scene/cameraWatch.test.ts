import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { CameraWatch } from './cameraWatch';

describe('camera watch', () => {
  it('reports a move or a turn once and then stays quiet', () => {
    const camera = new PerspectiveCamera();
    const watch = new CameraWatch();
    expect(watch.moved(camera)).toBe(false);
    camera.position.x = 1;
    expect(watch.moved(camera)).toBe(true);
    expect(watch.moved(camera)).toBe(false);
    camera.rotateY(0.1);
    expect(watch.moved(camera)).toBe(true);
    expect(watch.moved(camera)).toBe(false);
  });
});
