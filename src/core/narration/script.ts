export type NarrationStep =
  | { press: string; value: string }
  | { choose: string; value: string }
  | { drag: string; to: number; seconds?: number }
  | { jump: string }
  | { play: true }
  | { pause: true }
  | { reset: true }
  | { wait: number };

export interface NarrationCue {
  in: string;
  sentence?: number;
  share?: number;
  after?: boolean;
  at?: string;
  hold?: boolean;
  repeat?: boolean;
  steps: readonly NarrationStep[];
}

export interface NarrationScript {
  cues: readonly NarrationCue[];
}

export interface NarrationOffer {
  folder: string;
  seconds: Readonly<Record<string, number>>;
}
