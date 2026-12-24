import { clamp } from '@core/math';
import type { CloseUpSubject } from './assembly';
import type { CloseUpCard } from './closeUpCard';
import type { CloseUpPicture } from './closeUpPicture';
import type { ShownPicture } from './presentLabels';

export const CARD_FADE_S = 0.25;

export class CloseUp {
  private readonly card: Pick<CloseUpCard, 'fade' | 'pictureWidth'>;
  private readonly picture: Pick<CloseUpPicture, 'refresh'>;
  private readonly still: boolean;
  private share = 0;

  constructor(
    card: Pick<CloseUpCard, 'fade' | 'pictureWidth'>,
    picture: Pick<CloseUpPicture, 'refresh'>,
    still: boolean,
  ) {
    this.card = card;
    this.picture = picture;
    this.still = still;
  }

  update(
    shown: ShownPicture | null,
    subject: CloseUpSubject | null,
    deltaSeconds: number,
  ): boolean {
    if (!shown || !subject) return false;
    const goal = shown.view === 'pair' ? 1 : 0;
    const step = deltaSeconds / CARD_FADE_S;
    const jumps = this.still || shown.closed > 0;
    this.share = jumps ? goal : this.share + clamp(goal - this.share, -step, step);
    this.card.fade(Math.min(this.share, 1 - shown.closed));
    const drew = this.share > 0 && this.picture.refresh(subject, this.card.pictureWidth);
    return drew || this.share !== goal;
  }
}
