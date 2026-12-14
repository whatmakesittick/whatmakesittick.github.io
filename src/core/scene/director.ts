export interface Point {
  x: number;
  y: number;
  z: number;
}

export interface Pose {
  position: Point;
  target: Point;
}

export interface Director {
  shell: {
    rig: {
      camera: { position: Point };
      controls: { target: Point };
      jumpTo(pose: Pose): void;
      update(deltaSeconds: number): void;
      setDistanceLimits(limits: { min: number; max: number }): void;
    };
    highlighter: { setHighlight(parts: readonly string[]): void };
    invalidate(): void;
  };
  store: { getState(): unknown };
}

declare global {
  interface Window {
    wmitDirector?: Director;
  }
}

export function exposeDirector(shell: Director['shell'], store: Director['store']): void {
  window.wmitDirector = { shell, store };
}
