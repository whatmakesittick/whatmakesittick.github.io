export function bytesOf(base64: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
}

async function inflated(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function unfolded(step: number): number {
  return step % 2 === 0 ? step / 2 : -(step + 1) / 2;
}

export function sideOfGrid(count: number): number {
  const side = Math.round(Math.sqrt(count));
  if (side * side !== count) throw new Error('The grid is not square');
  return side;
}

export function stepsOfGrid(halves: Uint8Array): Int32Array {
  const count = halves.length / 2;
  const side = sideOfGrid(count);
  const steps = new Int32Array(count);
  for (let row = 0; row < side; row += 1) {
    let sum = 0;
    for (let index = row * side; index < (row + 1) * side; index += 1) {
      sum += unfolded(halves[index] + (halves[count + index] << 8));
      steps[index] = sum + (row > 0 ? steps[index - side] : 0);
    }
  }
  return steps;
}

export async function readPackedGrid(base64: string): Promise<Int32Array> {
  return stepsOfGrid(await inflated(bytesOf(base64)));
}
