/** WebAudio impact thumps, synthesised on the fly (no assets). */

export interface ImpactAudio {
  /**
   * Creates/resumes the AudioContext. Must be called from a user gesture
   * (pointerdown/keydown); until then `play` is a silent no-op, so no context is
   * created before a gesture and no thumps queue up while it is suspended.
   */
  unlock(): void;
  /** `inten` 0..1 hit strength, `volume` 0..1 master volume. */
  play(inten: number, volume: number): void;
  close(): void;
}

export function createImpactAudio(): ImpactAudio {
  let audioCtx: AudioContext | null = null;
  let unlocked = false;

  return {
    unlock() {
      unlocked = true;
      try {
        audioCtx ??= new AudioContext();
        if (audioCtx.state === 'suspended') void audioCtx.resume().catch(() => undefined);
      } catch {
        /* audio unavailable */
      }
    },
    play(inten, volume) {
      if (!unlocked || audioCtx?.state !== 'running') return;
      if (!(volume > 0) || !(inten > 0)) return;
      try {
        const t = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        const vol = Math.min(1, volume) * 0.5;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(90 + Math.min(1, inten) * 140, t);
        osc.frequency.exponentialRampToValueAtTime(50, t + 0.12);
        gain.gain.setValueAtTime(Math.max(0.001, vol * Math.min(1, inten)), t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(t);
        osc.stop(t + 0.16);
      } catch {
        /* audio unavailable */
      }
    },
    close() {
      if (audioCtx) void audioCtx.close().catch(() => undefined);
      audioCtx = null;
      unlocked = false;
    },
  };
}
