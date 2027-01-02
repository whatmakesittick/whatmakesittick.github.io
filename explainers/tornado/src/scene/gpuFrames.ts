import type { WebGLRenderer } from 'three';

type Context = Pick<
  WebGL2RenderingContext,
  | 'fenceSync'
  | 'getSyncParameter'
  | 'deleteSync'
  | 'flush'
  | 'SYNC_GPU_COMMANDS_COMPLETE'
  | 'SYNC_STATUS'
  | 'SIGNALED'
>;

export interface FrameCount {
  next(): number;
  isCrowded(): boolean;
  dispose(): void;
}

const MOST_QUEUED = 6;

export class GpuFrames implements FrameCount {
  private readonly gl: Context;
  private readonly fences: WebGLSync[] = [];
  private finished = 0;

  constructor(renderer: Pick<WebGLRenderer, 'getContext'>) {
    this.gl = renderer.getContext() as WebGL2RenderingContext;
  }

  next(): number {
    const { gl, fences } = this;
    this.countFinished();
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (fence) fences.push(fence);
    gl.flush();
    return this.finished;
  }

  isCrowded(): boolean {
    this.countFinished();
    return this.fences.length >= MOST_QUEUED;
  }

  dispose(): void {
    this.fences.splice(0).forEach((fence) => this.gl.deleteSync(fence));
  }

  private countFinished(): void {
    const { gl, fences } = this;
    while (fences.length > 0 && this.isDone(fences[0])) {
      const fence = fences.shift();
      if (fence) gl.deleteSync(fence);
      this.finished += 1;
    }
  }

  private isDone(fence: WebGLSync): boolean {
    const { gl } = this;
    return gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED;
  }
}
