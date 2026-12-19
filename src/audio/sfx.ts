import type { MaterialId } from '../sim/materials';

/**
 * All the game's sounds are synthesised on the fly with the Web Audio API:
 * nothing to download, and they work offline.
 */
class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private engine: { osc: OscillatorNode; osc2: OscillatorNode; gain: GainNode; filter: BiquadFilterNode } | null = null;
  private wind: { gain: GainNode; filter: BiquadFilterNode; src: AudioBufferSourceNode } | null = null;
  private rain: { gain: GainNode } | null = null;
  private rumble: { gain: GainNode } | null = null;
  private lapping: { gain: GainNode } | null = null;
  private birds = 0;
  private ambience: { birds: boolean; water: boolean } | null = null;
  enabled = true;

  /**
   * Starts the sound, or wakes it up. A browser only allows it from a touch or a key press, which is
   * why every screen calls this again. The app needs no such leave: there the sound output opens at
   * launch, behind the launch screen, so that the first tap is heard and costs no hitch.
   */
  unlock(): void {
    if (!this.enabled) return;
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.85;
        // A whole bridge giving way at once must stay a sound, not a crackle of saturation.
        const limiter = this.ctx.createDynamicsCompressor();
        limiter.threshold.value = -8;
        limiter.knee.value = 8;
        limiter.ratio.value = 10;
        limiter.attack.value = 0.003;
        limiter.release.value = 0.2;
        this.master.connect(limiter).connect(this.ctx.destination);
        const len = this.ctx.sampleRate * 2;
        this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noise.getChannelData(0);
        let seed = 7;
        for (let i = 0; i < len; i++) {
          seed = (seed * 1103515245 + 12345) & 0x7fffffff;
          data[i] = (seed / 0x3fffffff - 1) * 0.9;
        }
      }
      // 'interrupted' is what iOS reports after a phone call or a trip to the home screen.
      if (this.ctx.state !== 'running')
        this.ctx
          .resume()
          .then(() => this.applyAmbience())
          .catch(() => {});
      else this.applyAmbience();
    } catch {
      this.ctx = null;
    }
  }

  /** The app went to the background: silence everything at once. */
  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }

  resume(): void {
    // Refused until the player touches the screen again: `unlock` then takes over.
    if (this.enabled && this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) {
      this.stopEngine();
      this.setWind(0);
      this.setRain(0);
      this.setQuake(0);
      this.applyAmbience();
    } else {
      this.unlock();
    }
  }

  private ready(): AudioContext | null {
    return this.enabled && this.ctx && this.master && this.ctx.state === 'running' ? this.ctx : null;
  }

  private tone(freq: number, duration: number, type: OscillatorType, volume: number, slideTo?: number, delay = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(this.master!);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  private burst(duration: number, freq: number, q: number, volume: number, type: BiquadFilterType = 'bandpass', slideTo?: number, delay = 0): void {
    const ctx = this.ready();
    if (!ctx || !this.noise) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t);
    if (slideTo) filter.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter).connect(gain).connect(this.master!);
    src.start(t, Math.random() * 1.5);
    src.stop(t + duration + 0.05);
  }

  tap(): void {
    this.tone(660, 0.06, 'triangle', 0.12, 880);
  }

  place(mat: MaterialId): void {
    if (mat === 'cable') this.tone(520, 0.18, 'triangle', 0.16, 780);
    // A thicker rope: the same pluck, an octave lower.
    else if (mat === 'maincable') this.tone(260, 0.24, 'triangle', 0.2, 390);
    else if (mat === 'steel') {
      this.tone(1240, 0.22, 'sine', 0.12);
      this.tone(1860, 0.16, 'sine', 0.06);
    } else if (mat === 'girder') {
      // A heavier piece of steel: the same ring, a fifth lower, and the thud of its weight.
      this.tone(830, 0.3, 'sine', 0.13);
      this.tone(1245, 0.22, 'sine', 0.06);
      this.tone(120, 0.1, 'sine', 0.22, 80);
    } else if (mat === 'road') this.burst(0.09, 300, 1.2, 0.35, 'lowpass');
    else if (mat === 'damper') this.burst(0.16, 2200, 0.8, 0.22, 'bandpass', 700);
    else {
      this.burst(0.05, 900, 3, 0.3);
      this.tone(240, 0.08, 'sine', 0.2, 170);
    }
  }

  erase(): void {
    this.burst(0.12, 1400, 1.5, 0.18, 'bandpass', 500);
  }

  invalid(): void {
    this.tone(180, 0.12, 'square', 0.07, 140);
  }

  /** A member gives way: a crack for wood, a clang for steel, a twang for cable. */
  snap(mat: MaterialId): void {
    if (mat === 'cable') {
      this.tone(900, 0.35, 'sawtooth', 0.14, 120);
      this.burst(0.08, 3000, 2, 0.2);
    } else if (mat === 'maincable') {
      this.tone(450, 0.5, 'sawtooth', 0.2, 60);
      this.burst(0.12, 2200, 1.6, 0.3);
    } else if (mat === 'steel' || mat === 'girder') {
      this.tone(mat === 'girder' ? 274 : 410, 0.5, 'square', 0.1, mat === 'girder' ? 264 : 396);
      this.tone(977, 0.45, 'sine', 0.12);
      this.tone(1630, 0.3, 'sine', 0.08);
      this.burst(0.06, 2500, 1, 0.3);
    } else if (mat === 'road') {
      this.burst(0.3, 500, 0.8, 0.5, 'lowpass', 120);
      this.tone(90, 0.3, 'sine', 0.35, 45);
    } else {
      this.burst(0.07, 1800, 2.5, 0.5);
      this.burst(0.22, 700, 1.2, 0.3, 'bandpass', 250, 0.03);
      this.tone(150, 0.18, 'triangle', 0.25, 70);
    }
  }

  splash(strength: number): void {
    const v = Math.min(0.6, 0.15 + strength * 0.05);
    this.burst(0.5, 900, 0.7, v, 'bandpass', 300);
    this.burst(0.25, 2600, 0.9, v * 0.6, 'highpass', 1200, 0.02);
  }

  thud(strength: number): void {
    const v = Math.min(0.5, 0.1 + strength * 0.05);
    this.tone(70, 0.25, 'sine', v, 38);
    this.burst(0.12, 240, 0.8, v * 0.7, 'lowpass');
  }

  /** A catapult lets go: the beam groans, the sling whips the air, the arm slams on its stop. */
  catapult(): void {
    this.tone(95, 0.3, 'sawtooth', 0.12, 180);
    this.burst(0.34, 500, 0.9, 0.3, 'bandpass', 2400, 0.04);
    this.tone(64, 0.3, 'sine', 0.4, 36, 0.3);
    this.burst(0.1, 320, 0.8, 0.35, 'lowpass', undefined, 0.3);
  }

  /** A boulder through the air, heard for the last `seconds` before it lands. */
  whistle(seconds: number, delay = 0): void {
    this.burst(seconds, 1500, 5, 0.07, 'bandpass', 520, delay);
  }

  /**
   * A boulder lands; `power` goes from 0, a knock, to 1, a blow at full speed. On timber it cracks,
   * on steel it rings, on a cable it twangs, on earth it thumps, on a cart it crunches.
   */
  boulder(power: number, on: MaterialId | 'ground' | 'vehicle' | 'boulder'): void {
    const v = Math.min(1, 0.25 + 0.75 * power);
    this.tone(62, 0.34, 'sine', 0.55 * v, 30);
    this.burst(0.16, 200, 0.7, 0.5 * v, 'lowpass');
    if (on === 'steel' || on === 'girder') {
      this.tone(523, 0.6, 'sine', 0.14 * v);
      this.tone(1318, 0.45, 'sine', 0.08 * v);
    } else if (on === 'cable' || on === 'maincable') {
      this.tone(160, 0.5, 'sawtooth', 0.12 * v, 90);
    } else if (on === 'ground') {
      this.burst(0.35, 900, 0.6, 0.22 * v, 'bandpass', 300, 0.02);
    } else if (on === 'boulder') {
      this.burst(0.05, 2600, 1.5, 0.4 * v);
    } else {
      this.burst(0.06, 1700, 2.2, 0.5 * v);
      this.burst(0.24, 620, 1.1, 0.3 * v, 'bandpass', 220, 0.03);
    }
  }

  start(): void {
    this.tone(392, 0.12, 'triangle', 0.14);
    this.tone(523, 0.16, 'triangle', 0.14, undefined, 0.1);
  }

  success(): void {
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.18, undefined, i * 0.11));
    this.tone(1047, 0.6, 'sine', 0.1, undefined, 0.44);
  }

  star(index: number): void {
    this.tone(880 * Math.pow(1.1225, index * 2), 0.3, 'sine', 0.16);
    this.tone(1760 * Math.pow(1.1225, index * 2), 0.2, 'sine', 0.06);
  }

  fail(): void {
    this.tone(330, 0.25, 'triangle', 0.16, 262);
    this.tone(247, 0.4, 'triangle', 0.16, 196, 0.2);
  }

  /** Continuous engine hum; `load` (0..1) follows the vehicles' speed. */
  setEngine(load: number): void {
    const ctx = this.ready();
    if (!ctx) return;
    if (!this.engine) {
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc2.type = 'square';
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      gain.gain.value = 0;
      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(gain).connect(this.master!);
      osc.start();
      osc2.start();
      this.engine = { osc, osc2, gain, filter };
    }
    const t = ctx.currentTime;
    const f = 46 + load * 44;
    this.engine.osc.frequency.setTargetAtTime(f, t, 0.12);
    this.engine.osc2.frequency.setTargetAtTime(f * 1.5, t, 0.12);
    this.engine.filter.frequency.setTargetAtTime(220 + load * 260, t, 0.15);
    this.engine.gain.gain.setTargetAtTime(load > 0.02 ? 0.035 + load * 0.035 : 0, t, 0.2);
  }

  stopEngine(): void {
    if (!this.engine || !this.ctx) return;
    this.engine.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
  }

  /** Wind noise whose level follows the wind speed (m/s). */
  setWind(speed: number): void {
    const ctx = this.ready();
    if (!ctx || !this.noise) {
      if (this.wind && this.ctx) this.wind.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
      return;
    }
    if (!this.wind) {
      if (speed <= 0) return;
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 0.6;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.master!);
      src.start();
      this.wind = { gain, filter, src };
    }
    const t = ctx.currentTime;
    const a = Math.min(1, Math.abs(speed) / 35);
    this.wind.filter.frequency.setTargetAtTime(280 + a * 700, t, 0.4);
    this.wind.gain.gain.setTargetAtTime(a * 0.22, t, 0.4);
  }

  /** A looping noise source through a filter, starting silent. */
  private loop(type: BiquadFilterType, freq: number, q: number): { gain: GainNode; filter: BiquadFilterNode } | null {
    const ctx = this.ready();
    if (!ctx || !this.noise) return null;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.master!);
    src.start(0, Math.random() * 1.5);
    return { gain, filter };
  }

  /** The hiss of rain; `level` goes from 0 (dry) to 1 (downpour). */
  setRain(level: number): void {
    if (!this.rain) {
      if (level <= 0) return;
      const hiss = this.loop('highpass', 1800, 0.4);
      if (!hiss) return;
      this.rain = { gain: hiss.gain };
    }
    if (!this.ctx) return;
    this.rain.gain.gain.setTargetAtTime(this.enabled ? level * 0.11 : 0, this.ctx.currentTime, 0.5);
  }

  /** The ground's rumble during an earthquake; `level` follows the strength of the shaking, 0 to 1. */
  setQuake(level: number): void {
    if (!this.rumble) {
      if (level <= 0) return;
      const deep = this.loop('lowpass', 110, 0.7);
      if (!deep) return;
      this.rumble = { gain: deep.gain };
    }
    if (!this.ctx) return;
    this.rumble.gain.gain.setTargetAtTime(this.enabled ? level * 0.7 : 0, this.ctx.currentTime, 0.15);
  }

  /** Thunder: a crack if the strike is close, then a long rolling rumble. */
  thunder(strength: number, delay = 0): void {
    if (strength > 0.8) this.burst(0.14, 1400, 0.5, 0.22 * strength, 'highpass', undefined, delay);
    this.burst(2.6, 420, 0.4, 0.6 * strength, 'lowpass', 60, delay + 0.03);
    this.burst(1.8, 180, 0.5, 0.35 * strength, 'lowpass', 70, delay + 0.9);
    this.tone(58, 2.2, 'sine', 0.3 * strength, 34, delay + 0.05);
  }

  /** Background life of a level: birdsong in fair weather, water lapping by a river. Pass null to stop. */
  setAmbience(ambience: { birds: boolean; water: boolean } | null): void {
    this.ambience = ambience;
    this.applyAmbience();
  }

  private applyAmbience(): void {
    const a = this.enabled ? this.ambience : null;
    if (a?.water && !this.lapping) {
      const wash = this.loop('lowpass', 520, 0.3);
      if (wash) this.lapping = { gain: wash.gain };
    }
    if (this.lapping && this.ctx) this.lapping.gain.gain.setTargetAtTime(a?.water ? 0.1 : 0, this.ctx.currentTime, 0.6);
    if (a?.birds && !this.birds) {
      this.birds = window.setInterval(() => {
        if (document.hidden || Math.random() > 0.12) return;
        // A phrase of a few quick, rising notes.
        const base = 2400 + Math.random() * 1500;
        const notes = 2 + Math.floor(Math.random() * 4);
        for (let i = 0; i < notes; i++) {
          this.tone(base * (1 + 0.06 * i), 0.07 + Math.random() * 0.05, 'sine', 0.05, base * (1.18 + 0.06 * i), i * (0.09 + Math.random() * 0.03));
        }
      }, 450);
    } else if (!a?.birds && this.birds) {
      clearInterval(this.birds);
      this.birds = 0;
    }
  }

  // ───────────────────────────── The harbour ─────────────────────────────

  private pump: { gain: GainNode; filter: BiquadFilterNode } | null = null;

  /** The bell of a bridge that is about to move: three strokes to open, two lower ones to close. */
  bell(open: boolean): void {
    const base = open ? 1320 : 990;
    for (let i = 0; i < (open ? 3 : 2); i++) {
      this.tone(base, 0.32, 'sine', 0.13, undefined, i * 0.2);
      this.tone(base * 2.76, 0.18, 'sine', 0.05, undefined, i * 0.2);
    }
  }

  /** A lock draws its bar, or drives it home. */
  latch(locked: boolean): void {
    this.tone(locked ? 96 : 120, 0.14, 'sine', 0.32, 60);
    this.burst(0.05, locked ? 1900 : 1300, 2.5, 0.28);
    if (locked) this.tone(740, 0.22, 'sine', 0.07, undefined, 0.02);
  }

  /** A boat runs into the bridge: timber gives, and the hull booms. */
  crunch(): void {
    this.burst(0.09, 1500, 2, 0.55);
    this.burst(0.4, 520, 1, 0.4, 'bandpass', 160, 0.04);
    this.tone(58, 0.55, 'sine', 0.5, 30);
  }

  /** A boat announces itself: 0, the deep horn of a ship; 1, that of a working boat; 2, the hooter of a yacht. */
  horn(kind: 0 | 1 | 2): void {
    if (kind === 2) {
      this.tone(466, 0.22, 'square', 0.05);
      this.tone(466, 0.3, 'square', 0.05, undefined, 0.3);
      return;
    }
    const f = kind === 0 ? 98 : 155;
    const long = kind === 0 ? 1.5 : 0.9;
    this.tone(f, long, 'sawtooth', 0.11);
    this.tone(f * 1.5, long, 'sawtooth', 0.05);
    this.tone(f * 2.01, long, 'triangle', 0.05);
  }

  /** The pump that drives the pistons: a whine whose pitch follows their pace, from 0 (at rest) to 1. */
  setPump(level: number): void {
    if (!this.pump) {
      if (level <= 0) return;
      this.pump = this.loop('bandpass', 420, 5);
      if (!this.pump) return;
    }
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.pump.filter.frequency.setTargetAtTime(330 + 260 * level, t, 0.1);
    this.pump.gain.gain.setTargetAtTime(this.enabled && level > 0 ? 0.1 + 0.12 * level : 0, t, 0.12);
  }
}

export const sfx = new Sfx();
