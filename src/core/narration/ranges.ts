interface TextPoint {
  node: Text;
  offset: number;
}

function textNodes(element: Element): Text[] {
  const walker = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node as Text);
  return nodes;
}

function pointAt(nodes: readonly Text[], position: number, atEnd: boolean): TextPoint | undefined {
  let passed = 0;
  for (const node of nodes) {
    const { length } = node.data;
    const inside = atEnd ? position <= passed + length : position < passed + length;
    if (inside) return { node, offset: position - passed };
    passed += length;
  }
  return undefined;
}

export function rangeOf(element: Element, start: number, end: number): Range | undefined {
  const nodes = textNodes(element);
  const first = pointAt(nodes, start, false);
  const last = pointAt(nodes, end, true);
  if (!first || !last) return undefined;
  const range = element.ownerDocument.createRange();
  range.setStart(first.node, first.offset);
  range.setEnd(last.node, last.offset);
  return range;
}

export function positionOf(element: Element, node: Node, offset: number): number | undefined {
  if (!element.contains(node)) return undefined;
  let passed = 0;
  for (const text of textNodes(element)) {
    if (text === node) return passed + offset;
    passed += text.data.length;
  }
  return undefined;
}
