const HIGHLIGHT_NAME = 'narration';
const BLOCK_ATTRIBUTE = 'data-narrated';

export class SentenceMarker {
  private block: Element | undefined;

  show(block: Element | undefined, range: Range | undefined): void {
    if (this.block !== block) {
      this.block?.removeAttribute(BLOCK_ATTRIBUTE);
      block?.setAttribute(BLOCK_ATTRIBUTE, '');
      this.block = block;
    }
    if (typeof Highlight === 'undefined' || !CSS.highlights) return;
    if (range) CSS.highlights.set(HIGHLIGHT_NAME, new Highlight(range));
    else CSS.highlights.delete(HIGHLIGHT_NAME);
  }

  clear(): void {
    this.show(undefined, undefined);
  }
}
