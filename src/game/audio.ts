import type { SimEvent } from './types';

class GameAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sr * 0.6, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  private randPitch(base: number): number {
    return base * (0.92 + Math.random() * 0.16);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    gainPeak: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(this.randPitch(freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(duration: number, filterFreq: number, gainPeak: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(this.randPitch(filterFreq), now);
    filter.Q.setValueAtTime(1.1, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public playEvent(ev: SimEvent): void {
    if (this.muted) return;
    switch (ev.type) {
      case 'jump':
        this.playTone(170, 390, 0.12, 'triangle', 0.08);
        break;
      case 'punch_hit':
        this.playTone(135, 55, 0.09, 'square', 0.11);
        this.playNoise(0.07, 900, 0.09);
        break;
      case 'building_hit':
        this.playTone(110, 42, 0.14, 'sawtooth', 0.12);
        this.playNoise(0.14, 1800, 0.13);
        break;
      case 'building_collapse':
        this.playTone(88, 28, 0.55, 'sawtooth', 0.2);
        this.playNoise(0.55, 320, 0.22);
        break;
      case 'stomp_land':
        this.playTone(140, 36, 0.24, 'triangle', 0.18);
        this.playNoise(0.18, 420, 0.15);
        break;
      case 'special_cast':
        this.playTone(220, 75, 0.42, 'sawtooth', 0.18);
        this.playTone(440, 140, 0.35, 'square', 0.1);
        this.playNoise(0.32, 1200, 0.14);
        break;
      case 'enemy_hit':
        this.playTone(260, 110, 0.09, 'square', 0.1);
        break;
      case 'enemy_ko':
        this.playTone(160, 38, 0.26, 'sawtooth', 0.16);
        this.playNoise(0.24, 650, 0.17);
        break;
      case 'player_hurt':
        this.playTone(190, 70, 0.18, 'sawtooth', 0.15);
        break;
      case 'trap_zap':
        this.playTone(680, 240, 0.16, 'square', 0.11);
        break;
      case 'pickup':
        this.playTone(520, 880, 0.14, 'triangle', 0.12);
        break;
      case 'cage_rescue':
        this.playTone(587.33, 987.77, 0.22, 'triangle', 0.15);
        setTimeout(() => {
          this.playTone(880, 1174.66, 0.26, 'triangle', 0.13);
        }, 70);
        break;
      case 'technician_chomp':
        this.playTone(320, 145, 0.11, 'square', 0.12);
        this.playNoise(0.08, 620, 0.09);
        break;
      case 'stage_clear':
        this.playFanfare();
        break;
      case 'game_over':
        this.playDefeat();
        break;
    }
  }

  public playFanfare(): void {
    const notes = [392, 493.88, 587.33, 783.99];
    notes.forEach((freq, idx) => {
      setTimeout(() => {
        this.playTone(freq, freq * 1.02, 0.22, 'triangle', 0.14);
      }, idx * 95);
    });
  }

  public playDefeat(): void {
    const notes = [293.66, 261.63, 220, 164.81];
    notes.forEach((freq, idx) => {
      setTimeout(() => {
        this.playTone(freq, freq * 0.94, 0.25, 'sawtooth', 0.12);
      }, idx * 120);
    });
  }
}

export const gameAudio = new GameAudio();
