import type { WebGLRenderer } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { compileGently, untilDrawn } from './linking';

function rendererThat(linksAside: boolean) {
  const order: string[] = [];
  const programs: unknown[] = [];
  const renderer = { extensions: { has: () => linksAside }, info: { programs } };
  const job = (name: string) =>
    vi.fn(async () => {
      order.push(`compile ${name}`);
      programs.push({ getUniforms: () => order.push(`link ${name}`) });
    });
  return { order, job, renderer: renderer as unknown as WebGLRenderer };
}

describe('compileGently', () => {
  it('starts everything at once where the browser links aside', async () => {
    const { order, job, renderer } = rendererThat(true);
    await compileGently(renderer, [job('sky'), job('land')]);
    expect(order).toEqual(['compile sky', 'compile land']);
  });

  it('takes one program after the other elsewhere', async () => {
    const { order, job, renderer } = rendererThat(false);
    await compileGently(renderer, [job('sky'), job('land')]);
    expect(order).toEqual(['compile sky', 'link sky', 'compile land', 'link land']);
  });
});

describe('untilDrawn', () => {
  it('waits until the graphics card has done its work', async () => {
    const answers = ['waiting', 'waiting', 'done'];
    const gl = {
      SIGNALED: 'done',
      fenceSync: () => 'fence',
      flush: vi.fn(),
      isContextLost: () => false,
      getSyncParameter: vi.fn(() => answers.shift()),
      deleteSync: vi.fn(),
    };
    await untilDrawn({ getContext: () => gl as unknown as WebGL2RenderingContext });
    expect(gl.getSyncParameter).toHaveBeenCalledTimes(3);
    expect(gl.deleteSync).toHaveBeenCalledWith('fence');
  });

  it('does not wait on a lost context', async () => {
    const gl = { fenceSync: () => null };
    await expect(
      untilDrawn({ getContext: () => gl as unknown as WebGL2RenderingContext }),
    ).resolves.toBeUndefined();
  });
});
