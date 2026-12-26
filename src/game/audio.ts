class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainLevel = 0.08,
    delay = 0
  ): void {
    if (this.muted) return;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainLevel, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noise(duration: number, gainLevel = 0.07, filterFreq = 900, delay = 0): void {
    if (this.muted) return;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const bufferSize = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.frequency.exponentialRampToValueAtTime(160, now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainLevel, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    source.start(now);
    source.stop(now + duration + 0.02);
  }

  public hitLight(): void {
    this.noise(0.07, 0.07, 1300);
    this.tone(180, 75, 0.08, 'triangle', 0.07);
  }

  public hitHeavy(): void {
    this.noise(0.14, 0.11, 800);
    this.tone(140, 42, 0.16, 'sawtooth', 0.09);
  }

  public shieldClang(): void {
    this.tone(920, 640, 0.14, 'square', 0.045);
    this.tone(1420, 980, 0.18, 'triangle', 0.06);
  }

  public beam(): void {
    this.tone(680, 180, 0.18, 'sawtooth', 0.06);
    this.tone(1120, 420, 0.15, 'sine', 0.05);
  }

  public arrow(): void {
    this.noise(0.06, 0.05, 2800);
    this.tone(520, 220, 0.08, 'triangle', 0.05);
  }

  public web(): void {
    this.noise(0.09, 0.05, 3200);
    this.tone(880, 320, 0.07, 'sine', 0.04);
  }

  public lightning(): void {
    this.noise(0.28, 0.12, 2200);
    this.tone(240, 48, 0.25, 'sawtooth', 0.08);
    this.tone(920, 180, 0.12, 'square', 0.04, 0.03);
  }

  public smash(): void {
    this.noise(0.26, 0.14, 480);
    this.tone(98, 32, 0.3, 'triangle', 0.12);
  }

  public dash(): void {
    this.noise(0.1, 0.06, 1800);
    this.tone(360, 140, 0.1, 'sine', 0.04);
  }

  public tagSwitch(): void {
    this.tone(420, 660, 0.12, 'triangle', 0.06);
    this.tone(660, 880, 0.14, 'sine', 0.06, 0.05);
  }

  public ultimate(): void {
    this.noise(0.45, 0.12, 1600);
    this.tone(180, 440, 0.22, 'sawtooth', 0.07);
    this.tone(360, 96, 0.42, 'sawtooth', 0.09, 0.14);
    this.tone(720, 540, 0.35, 'triangle', 0.06, 0.16);
  }

  public hurt(): void {
    this.noise(0.1, 0.08, 650);
    this.tone(160, 60, 0.14, 'sawtooth', 0.08);
  }

  public pickup(): void {
    this.tone(580, 880, 0.1, 'sine', 0.06);
    this.tone(880, 1180, 0.12, 'triangle', 0.05, 0.06);
  }

  public bossAlert(): void {
    this.tone(110, 82, 0.35, 'sawtooth', 0.08);
    this.tone(165, 110, 0.35, 'sawtooth', 0.06, 0.08);
  }

  public victory(): void {
    const notes = [392, 523.25, 659.25, 783.99];
    notes.forEach((n, i) => {
      this.tone(n, n * 1.01, 0.32, 'triangle', 0.07, i * 0.1);
    });
  }

  public defeat(): void {
    const notes = [311.13, 277.18, 246.94, 196];
    notes.forEach((n, i) => {
      this.tone(n, n * 0.96, 0.36, 'sawtooth', 0.055, i * 0.14);
    });
  }

  public click(): void {
    this.tone(540, 720, 0.05, 'triangle', 0.04);
  }
}

export const soundEngine = new SoundEngine();
