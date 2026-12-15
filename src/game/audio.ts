// Web Audio API chiptune music & SFX synthesizer for Realms

type MusicContext = 'title' | 'overworld' | 'town' | 'dungeon' | 'combat' | 'boss' | 'dead_realm' | 'none';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private volume = 0.35;
  private currentTheme: MusicContext = 'none';
  private loopTimer: number | null = null;
  private stepIdx = 0;

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureCtx();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (m) {
      this.stopMusic();
    } else {
      const prev = this.currentTheme;
      this.currentTheme = 'none';
      if (prev !== 'none') this.playMusic(prev);
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainLevel = 0.12,
    slideTo?: number
  ) {
    const ctx = this.ensureCtx();
    if (!ctx || this.muted || freq <= 0) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainLevel * this.volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public sfx(
    kind:
      | 'step'
      | 'slash'
      | 'parry'
      | 'block'
      | 'light'
      | 'shadow'
      | 'fury'
      | 'hit'
      | 'heal'
      | 'coin'
      | 'levelUp'
      | 'portal'
      | 'save'
  ) {
    if (this.muted) return;
    switch (kind) {
      case 'step':
        this.playTone(130, 0.045, 'triangle', 0.06, 90);
        break;
      case 'slash':
        this.playTone(520, 0.09, 'sawtooth', 0.16, 170);
        break;
      case 'parry':
        this.playTone(980, 0.14, 'square', 0.18, 1320);
        setTimeout(() => this.playTone(1320, 0.16, 'triangle', 0.16), 55);
        break;
      case 'block':
        this.playTone(220, 0.12, 'square', 0.14, 140);
        break;
      case 'light':
        this.playTone(523.25, 0.15, 'sine', 0.18);
        setTimeout(() => this.playTone(659.25, 0.16, 'sine', 0.18), 60);
        setTimeout(() => this.playTone(783.99, 0.22, 'triangle', 0.18), 120);
        break;
      case 'shadow':
        this.playTone(240, 0.18, 'sawtooth', 0.16, 95);
        setTimeout(() => this.playTone(185, 0.22, 'square', 0.14, 75), 70);
        break;
      case 'fury':
        this.playTone(140, 0.25, 'sawtooth', 0.22, 420);
        setTimeout(() => this.playTone(440, 0.28, 'sawtooth', 0.2, 110), 110);
        break;
      case 'hit':
        this.playTone(165, 0.12, 'sawtooth', 0.18, 65);
        break;
      case 'heal':
        this.playTone(440, 0.14, 'sine', 0.16);
        setTimeout(() => this.playTone(554.37, 0.16, 'sine', 0.16), 80);
        setTimeout(() => this.playTone(659.25, 0.24, 'sine', 0.16), 160);
        break;
      case 'coin':
        this.playTone(987.77, 0.07, 'square', 0.12);
        setTimeout(() => this.playTone(1318.5, 0.16, 'square', 0.12), 65);
        break;
      case 'levelUp':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          setTimeout(() => this.playTone(f, 0.18, 'triangle', 0.2), i * 85);
        });
        break;
      case 'portal':
        this.playTone(320, 0.28, 'sine', 0.18, 680);
        break;
      case 'save':
        this.playTone(659.25, 0.1, 'triangle', 0.14);
        setTimeout(() => this.playTone(880, 0.18, 'triangle', 0.14), 80);
        break;
    }
  }

  public stopMusic() {
    if (this.loopTimer !== null) {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
  }

  public playMusic(theme: MusicContext) {
    if (this.currentTheme === theme && this.loopTimer !== null) return;
    this.currentTheme = theme;
    this.stopMusic();
    if (this.muted || theme === 'none') return;

    const melodies: Record<Exclude<MusicContext, 'none'>, { tempoMs: number; notes: number[]; wave: OscillatorType }> = {
      title: {
        tempoMs: 420,
        wave: 'triangle',
        notes: [293.66, 349.23, 440, 392, 349.23, 329.63, 293.66, 220],
      },
      overworld: {
        tempoMs: 360,
        wave: 'triangle',
        notes: [329.63, 392, 440, 523.25, 493.88, 392, 440, 329.63],
      },
      town: {
        tempoMs: 400,
        wave: 'sine',
        notes: [392, 440, 493.88, 587.33, 523.25, 493.88, 440, 392],
      },
      dungeon: {
        tempoMs: 380,
        wave: 'square',
        notes: [220, 233.08, 261.63, 220, 196, 220, 174.61, 164.81],
      },
      dead_realm: {
        tempoMs: 430,
        wave: 'sawtooth',
        notes: [146.83, 174.61, 164.81, 138.59, 146.83, 220, 196, 130.81],
      },
      combat: {
        tempoMs: 210,
        wave: 'square',
        notes: [329.63, 392, 440, 329.63, 493.88, 440, 392, 349.23],
      },
      boss: {
        tempoMs: 185,
        wave: 'sawtooth',
        notes: [220, 261.63, 329.63, 311.13, 220, 349.23, 329.63, 246.94],
      },
    };

    const config = melodies[theme];
    this.stepIdx = 0;
    this.loopTimer = window.setInterval(() => {
      if (this.muted) return;
      const note = config.notes[this.stepIdx % config.notes.length];
      this.playTone(note, (config.tempoMs / 1000) * 0.85, config.wave, 0.065);
      if (this.stepIdx % 2 === 0) {
        this.playTone(note * 0.5, (config.tempoMs / 1000) * 0.9, 'triangle', 0.05);
      }
      this.stepIdx += 1;
    }, config.tempoMs);
  }
}

export const soundEngine = new SoundEngine();
