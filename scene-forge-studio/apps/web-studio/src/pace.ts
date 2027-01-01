// How finely the preview draws while it plays, when the quality is left to the studio. Four fixed steps of what is seen on the screen: every
// other size makes the graphics chip set up its surfaces again. What counts is the time between the frames that are really shown (asking the
// chip whether it is done is answered at once in Chrome, whatever it still has to do).
export const STEPS = [1, 0.75, 0.5, 0.35];
export class Pace {
  private at = 0; private last = 0; private slow = 0; private fast = 0; private tried = 0; /** how often the size changed */ changes = 0;
  get share() { return STEPS[this.at]!; }
  stop() { this.last = 0; this.slow = this.fast = 0; }
  /** A frame of the film is drawn now (ms). */
  frame(now: number, fps: number) { const d = now - this.last, want = 1000 / fps; if (!this.last) { this.last = now; return; } this.last = now; if (d > 1000) return;   // (the page was away)
    if (d > want * 1.45) { this.slow++; this.fast = 0; } else { this.fast++; this.slow = Math.max(0, this.slow - 0.25); }
    if (this.slow >= (d > want * 3 ? 6 : 12) && this.at < STEPS.length - 1) { this.at++; this.changes++; this.slow = this.fast = 0; }
    else if (this.fast >= 240 * (1 + this.tried) && this.at > 0) { this.at--; this.changes++; this.tried++ /* each time it was too much, it waits longer before it tries again */; this.slow = this.fast = 0; } }
}
