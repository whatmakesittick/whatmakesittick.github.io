import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { onLanguageChanged } from '@core/i18n';

const STYLE = {
  padding: '2px 7px',
  color: '#f4f1ea',
  fontSize: '12px',
  fontWeight: '600',
  whiteSpace: 'nowrap',
  textShadow: '0 0 3px rgb(0 0 0 / 0.9), 0 0 8px rgb(0 0 0 / 0.7)',
} as const;

const BESIDE = {
  right: [0, 0.5],
  left: [1, 0.5],
  above: [0.5, 1],
  below: [0.5, 0],
} as const;

export type Beside = keyof typeof BESIDE;

export class Written {
  readonly object = new CSS2DObject(document.createElement('span'));
  private readonly stopTranslating: () => void;
  private readonly says: () => string;

  constructor(says: () => string, beside: Beside, style: Partial<CSSStyleDeclaration> = {}) {
    this.says = says;
    this.stand(beside);
    Object.assign(this.object.element.style, STYLE, style);
    this.stopTranslating = onLanguageChanged(() => this.write());
    this.write();
  }

  stand(beside: Beside): void {
    const [x, y] = BESIDE[beside];
    this.object.center.set(x, y);
  }

  write(): void {
    const text = this.says();
    if (this.object.element.textContent !== text) this.object.element.textContent = text;
  }

  dispose(): void {
    this.stopTranslating();
    this.object.removeFromParent();
    this.object.element.remove();
  }
}
