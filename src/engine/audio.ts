/** WebAudio impact thumps, synthesised on the fly (no assets). */

export interface ImpactAudio {
  /** `inten` 0..1 hit strength, `volume` 0..1 master volume. */
  play(inten: number, volume: number): void;
  close(): void;
}

export function createImpactAudio(): ImpactAudio {
  let audioCtx: AudioContext | null = null;

  return {
    play(inten, volume) {
      try {
        audioCtx ??= new AudioContext();
        if (audioCtx.state === 'suspended') void audioCtx.resume().catch(() => undefined);
        const t = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        const vol = volume * 0.5;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(90 + inten * 140, t);
        osc.frequency.exponentialRampToValueAtTime(50, t + 0.12);
        gain.gain.setValueAtTime(Math.max(0.001, vol * inten), t);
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
    },
  };
}
