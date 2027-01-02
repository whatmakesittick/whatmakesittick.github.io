import type { WebGLRenderer } from 'three';
import { yieldToMain } from '@core/scene/pacing';

export type Compiling = () => Promise<unknown>;

const LINKS_ASIDE = 'KHR_parallel_shader_compile';

export async function compileGently(
  { extensions, info }: Pick<WebGLRenderer, 'extensions' | 'info'>,
  jobs: readonly Compiling[],
): Promise<void> {
  if (extensions.has(LINKS_ASIDE)) {
    await Promise.all(jobs.map((compile) => compile()));
    return;
  }
  const linked = new Set<unknown>();
  for (const compile of jobs) {
    await yieldToMain();
    await compile();
    for (const program of info.programs ?? []) {
      if (linked.has(program)) continue;
      linked.add(program);
      program.getUniforms();
    }
  }
}

const LOOK_EVERY_MS = 12;
const LONGEST_WAIT_MS = 6000;

export async function untilDrawn(renderer: Pick<WebGLRenderer, 'getContext'>): Promise<void> {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!fence) return;
  gl.flush();
  const latest = performance.now() + LONGEST_WAIT_MS;
  do await new Promise((resolve) => setTimeout(resolve, LOOK_EVERY_MS));
  while (
    !gl.isContextLost() &&
    gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED &&
    performance.now() < latest
  );
  gl.deleteSync(fence);
}
