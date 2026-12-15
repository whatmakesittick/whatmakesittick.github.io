import { paintPixels } from './recipes';
import type { TextureId } from './recipes';

export interface PixelResponse {
  id: TextureId;
  pixels: Uint8Array;
}

const scope = self as unknown as Pick<Worker, 'postMessage'>;

self.onmessage = (event: MessageEvent<readonly TextureId[]>) => {
  event.data.forEach((id) => {
    const pixels = paintPixels(id);
    const response: PixelResponse = { id, pixels };
    scope.postMessage(response, [pixels.buffer]);
  });
};
